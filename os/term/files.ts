// Commands that move around and change the file system.
import { plural } from "@/lib/plural"
import { flags, inputs, lines, plain, readFile, span, walk, type Command, type Io } from "./command"
import { basename, dirname, entries, HOME, join, lookup, may, mkdir, modeString, remove, resolve, size, write, type FsNode } from "./fs"
import type { Span } from "./types"

const nameSpan = (name: string, node: FsNode, mark = false): Span =>
  node.children ? span(mark ? `${name}/` : name, "dir") : node.mode & 0o111 ? span(name, "exec") : span(name)

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

function stamp(mtime: string) {
  const d = new Date(mtime.length === 10 ? `${mtime}T12:00:00` : mtime)
  const two = (n: number) => String(n).padStart(2, "0")
  return `${MONTHS[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${two(d.getHours())}:${two(d.getMinutes())}`
}

function listing(io: Io, items: [string, FsNode][], set: Set<string>) {
  if (set.has("l")) {
    const width = Math.max(1, ...items.map(([, n]) => String(size(n)).length))
    for (const [name, n] of items) {
      const links = n.children ? 2 + Object.values(n.children).filter((c) => c.children).length : 1
      io.out(
        `${modeString(n)} ${String(links).padStart(2)} ${n.owner.padEnd(4)} ${n.owner.padEnd(4)} ${String(size(n)).padStart(width)} ${stamp(n.mtime)} `,
        nameSpan(name, n),
      )
    }
    return
  }
  // One per line into a pipe, columns on the screen.
  if (!io.tty || set.has("1")) return items.forEach(([name, n]) => io.out(nameSpan(name, n, true)))
  if (!items.length) return
  const cell = Math.max(...items.map(([name, n]) => name.length + (n.children ? 1 : 0))) + 2
  const cols = Math.max(1, Math.floor(io.host.columns() / cell))
  const rows = Math.ceil(items.length / cols)
  for (let r = 0; r < rows; r++) {
    const row: (string | Span)[] = []
    for (let i = r; i < items.length; i += rows) {
      const [name, n] = items[i]
      const s = nameSpan(name, n, true)
      row.push(s, " ".repeat(cell - s.t.length))
    }
    io.out(...row)
  }
}

export const fileCommands: Record<string, Command> = {
  ls: {
    group: "Files",
    summary: "list folder contents",
    usage: "ls [-la1] [path ...]",
    details: ["-l  long listing with permissions, owner, size and date", "-a  include names that start with a dot", "-1  one name per line"],
    run(io) {
      const { set, rest } = flags(io.args)
      const targets = rest.length ? rest : ["."]
      let status = 0
      const folders: [string, FsNode][] = []
      const files: [string, FsNode][] = []
      for (const target of targets) {
        const found = lookup(io.root, resolve(io.cwd, target))
        if (found.error !== undefined) status = io.fail(`cannot access '${target}': ${found.error}`)
        else if (found.node.children) folders.push([target, found.node])
        else files.push([target, found.node])
      }
      if (files.length) listing(io, files, set)
      folders.forEach(([target, dir], i) => {
        if (!may(dir, 4)) {
          status = io.fail(`cannot open directory '${target}': Permission denied`)
          return
        }
        if (targets.length > 1) io.out(`${i || files.length ? "\n" : ""}${target}:`)
        const items = entries(dir, set.has("a"))
        if (set.has("a")) {
          const up = lookup(io.root, resolve(io.cwd, `${target}/..`)).node ?? dir
          items.unshift([".", dir], ["..", up])
        }
        if (set.has("l")) io.out(`total ${Math.ceil(items.reduce((sum, [, n]) => sum + size(n), 0) / 1024)}`)
        listing(io, items, set)
      })
      return status
    },
  },
  cd: {
    group: "Files",
    summary: "change the current folder",
    usage: "cd [path | - ]",
    details: ["With no path goes home. cd - returns to the folder before."],
    run(io) {
      const target = io.args[0] === "-" ? (io.env.OLDPWD ?? io.cwd) : (io.args[0] ?? HOME)
      const path = resolve(io.cwd, target)
      const found = lookup(io.root, path)
      const error = found.error ?? (!found.node!.children ? "Not a directory" : may(found.node!, 1) ? undefined : "Permission denied")
      if (error) return io.fail(`${target}: ${error}`)
      io.env.OLDPWD = io.cwd
      io.env.PWD = path
      io.cwd = path
      if (io.args[0] === "-") io.out(path)
    },
  },
  pwd: { group: "Files", summary: "print the current folder", usage: "pwd", run: (io) => io.out(io.cwd) },
  tree: {
    group: "Files",
    summary: "draw a folder as a tree",
    usage: "tree [-a] [-L depth] [path]",
    run(io) {
      const args = [...io.args]
      const at = args.indexOf("-L")
      const depth = at >= 0 ? Number(args.splice(at, 2)[1]) : Infinity
      if (!(depth > 0)) return io.fail("Invalid level, must be greater than 0")
      const { set, rest } = flags(args)
      const target = rest[0] ?? "."
      const found = lookup(io.root, resolve(io.cwd, target))
      if (!found.node?.children) return io.fail(`${target}: ${found.error ?? "Not a directory"}`)
      let folders = 0
      let count = 0
      io.out(span(target, "dir"))
      const draw = (dir: FsNode, prefix: string, level: number) => {
        const items = may(dir, 4) ? entries(dir, set.has("a")) : []
        items.forEach(([name, n], i) => {
          const last = i === items.length - 1
          // Plain ASCII: box drawing characters are missing from the web font and would not line up.
          io.out(`${prefix}${last ? "`-- " : "|-- "}`, nameSpan(name, n))
          if (n.children) {
            folders++
            if (level < depth) draw(n, `${prefix}${last ? "    " : "|   "}`, level + 1)
          } else count++
        })
      }
      draw(found.node, "", 1)
      io.out("")
      io.out(`${plural(folders, "directory", "directories")}, ${plural(count, "file")}`)
    },
  },
  find: {
    group: "Files",
    summary: "search for files by name",
    usage: "find [path] [-name pattern] [-type f|d]",
    details: ["-name  match the file name; * and ? are wildcards (quote them)", "-type  f for files, d for folders"],
    run(io) {
      const args = [...io.args]
      const take = (flag: string) => {
        const at = args.indexOf(flag)
        return at < 0 ? undefined : args.splice(at, 2)[1]
      }
      const name = take("-name")
      const type = take("-type")
      const bad = args.find((a) => a.startsWith("-"))
      if (bad) return io.fail(`unknown predicate '${bad}'`)
      const match = name === undefined ? null : new RegExp(`^${name.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`)
      let status = 0
      for (const start of args.length ? args : ["."]) {
        const path = resolve(io.cwd, start)
        const found = lookup(io.root, path)
        if (found.error !== undefined) {
          status = io.fail(`'${start}': ${found.error}`)
          continue
        }
        for (const item of walk(io.root, path, start)) {
          if (type && (type === "d") !== Boolean(item.node.children)) continue
          if (match && !match.test(basename(item.path))) continue
          io.out(item.shown)
        }
      }
      return status
    },
  },
  mkdir: {
    group: "Files",
    summary: "make folders",
    usage: "mkdir path ...",
    details: ["New folders last until the tab closes, except under ~/notes."],
    run(io) {
      if (!io.args.length) return io.fail("missing operand")
      let status = 0
      for (const a of io.args) {
        const error = mkdir(io.root, resolve(io.cwd, a))
        if (error) status = io.fail(`cannot create directory '${a}': ${error}`)
      }
      return status
    },
  },
  touch: {
    group: "Files",
    summary: "create an empty file or update its date",
    usage: "touch file ...",
    run(io) {
      if (!io.args.length) return io.fail("missing file operand")
      let status = 0
      for (const a of io.args) {
        const error = write(io.root, resolve(io.cwd, a), "", true)
        if (error) status = io.fail(`cannot touch '${a}': ${error}`)
      }
      return status
    },
  },
  rm: {
    group: "Files",
    summary: "remove files or folders",
    usage: "rm [-rf] path ...",
    run(io) {
      const { set, rest } = flags(io.args)
      if (rest.some((a) => resolve(io.cwd, a) === "/")) {
        io.out(span("rm: nice try. This system is read only where it matters, and I like it here.", "warn"))
        // Asking to wipe everything earns a pretend crash, and nothing else.
        if (set.has("r") || set.has("R")) io.host.egg("panic")
        return 1
      }
      if (!rest.length) return set.has("f") ? 0 : io.fail("missing operand")
      let status = 0
      for (const a of rest) {
        const error = remove(io.root, resolve(io.cwd, a), set.has("r") || set.has("R"))
        if (error && !(set.has("f") && error === "No such file or directory")) status = io.fail(`cannot remove '${a}': ${error}`)
      }
      return status
    },
  },
  cp: { group: "Files", summary: "copy a file", usage: "cp source target", run: (io) => transfer(io, false) },
  mv: { group: "Files", summary: "move or rename a file", usage: "mv source target", run: (io) => transfer(io, true) },
}

function transfer(io: Io, move: boolean) {
  const [from, to, extra] = io.args
  if (!from || !to || extra) return io.fail("needs exactly a source and a target")
  const text = readFile(io, from)
  if (text === null) return 1
  const source = resolve(io.cwd, from)
  let target = resolve(io.cwd, to)
  if (lookup(io.root, target).node?.children) target = join(target, basename(source))
  if (target === source) return io.fail(`'${from}' and '${to}' are the same file`)
  if (move && !may(lookup(io.root, source).node!, 2)) return io.fail(`cannot move '${from}': Permission denied`)
  const error = write(io.root, target, text)
  if (error) return io.fail(`cannot write '${to}': ${error}`)
  if (move) {
    const failed = remove(io.root, source, false)
    if (failed) return io.fail(`cannot remove '${from}': ${failed}`)
  }
}

export const textCommands: Record<string, Command> = {
  nano: {
    group: "Text",
    summary: "edit a file",
    usage: "nano file",
    details: ["Ctrl+O writes the file, Ctrl+X leaves.", "Files under ~/notes are kept in this browser."],
    run(io) {
      const name = io.args[0]
      if (!name) return io.fail("usage: nano file")
      const path = resolve(io.cwd, name)
      const found = lookup(io.root, path)
      if (found.node?.children) return io.fail(`${name}: Is a directory`)
      if (found.node && !may(found.node, 4)) return io.fail(`${name}: Permission denied`)
      if (!found.node) {
        const folder = lookup(io.root, dirname(path))
        if (!folder.node?.children) return io.fail(`${name}: ${folder.error ?? "Not a directory"}`)
      }
      const target = found.node ?? lookup(io.root, dirname(path)).node!
      io.host.program({ type: "nano", path, text: found.node?.text ?? "", readonly: !may(target, 2) })
    },
  },
  cat: {
    group: "Text",
    summary: "print files",
    usage: "cat [-n] [file ...]",
    details: ["-n  number the lines", "Addresses in the output are links."],
    run(io) {
      const { set, rest } = flags(io.args)
      const found = inputs(io, rest)
      if (!found) return 1
      let n = 0
      for (const f of found) for (const l of lines(f.text)) io.out(set.has("n") ? `${String(++n).padStart(6)}  ${l}` : l)
      return found.length < rest.length ? 1 : 0
    },
  },
  less: {
    group: "Text",
    summary: "read text a screen at a time",
    usage: "less [file]",
    details: ["Arrows or j and k scroll, Space and b page, g and G jump, / searches, q quits."],
    run(io) {
      const found = inputs(io, io.args)
      if (!found?.length) return 1
      const text = found.map((f) => f.text).join("")
      if (!io.tty) return lines(text).forEach((l) => io.out(l))
      io.host.program({ type: "less", title: io.args[0] ?? "(standard input)", lines: lines(text).map((l) => [span(l)]) })
    },
  },
  head: { group: "Text", summary: "print the first lines", usage: "head [-n count] [file ...]", run: (io) => slice(io, (all, n) => all.slice(0, n)) },
  tail: { group: "Text", summary: "print the last lines", usage: "tail [-n count] [file ...]", run: (io) => slice(io, (all, n) => (n ? all.slice(-n) : [])) },
  grep: {
    group: "Text",
    summary: "print lines that match a pattern",
    usage: "grep [-inrvcF] pattern [file ...]",
    details: ["-i  ignore case", "-n  show line numbers", "-r  search folders", "-v  print the lines that do not match", "-c  count matches", "-F  treat the pattern as plain text"],
    run(io) {
      const { set, rest } = flags(io.args)
      const [pattern, ...paths] = rest
      if (pattern === undefined) {
        io.fail("usage: grep [-inrvcF] pattern [file ...]")
        return 2
      }
      let re: RegExp
      try {
        re = new RegExp(set.has("F") ? pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : pattern, set.has("i") ? "gi" : "g")
      } catch {
        io.fail(`invalid pattern '${pattern}'`)
        return 2
      }
      const recursive = set.has("r") || set.has("R")
      const targets = recursive
        ? (paths.length ? paths : ["."]).flatMap((p) =>
            [...walk(io.root, resolve(io.cwd, p), p)].filter((i) => !i.node.children && may(i.node, 4)).map((i) => i.shown),
          )
        : paths
      const found = recursive && !targets.length ? [] : inputs(io, targets)
      if (!found) return 2
      let hits = 0
      const named = recursive || targets.length > 1
      for (const f of found) {
        let count = 0
        lines(f.text).forEach((line, i) => {
          re.lastIndex = 0
          if (re.test(line) === set.has("v")) return
          count++
          if (set.has("c")) return
          const parts: (string | Span)[] = []
          if (named) parts.push(span(f.name, "dir"), ":")
          if (set.has("n")) parts.push(span(String(i + 1), "ok"), ":")
          let end = 0
          if (!set.has("v")) {
            for (const m of line.matchAll(re)) {
              if (!m[0]) continue
              parts.push(line.slice(end, m.index), span(m[0], "hi"))
              end = m.index + m[0].length
            }
          }
          io.out(...parts, line.slice(end))
        })
        hits += count
        if (set.has("c")) io.out(named ? `${f.name}:${count}` : String(count))
      }
      return hits ? 0 : 1
    },
  },
  wc: {
    group: "Text",
    summary: "count lines, words and bytes",
    usage: "wc [-lwc] [file ...]",
    run(io) {
      const { set, rest } = flags(io.args)
      const found = inputs(io, rest)
      if (!found) return 1
      for (const f of found) {
        const all = { l: f.text.split("\n").length - 1, w: f.text.split(/\s+/).filter(Boolean).length, c: new TextEncoder().encode(f.text).length }
        const wanted = (["l", "w", "c"] as const).filter((k) => !set.size || set.has(k))
        const numbers = wanted.map((k) => (wanted.length > 1 ? String(all[k]).padStart(7) : String(all[k]))).join(" ")
        io.out(f.name ? `${numbers} ${f.name}` : numbers)
      }
    },
  },
  sort: {
    group: "Text",
    summary: "sort lines",
    usage: "sort [-ru] [file ...]",
    run(io) {
      const { set, rest } = flags(io.args)
      const found = inputs(io, rest)
      if (!found) return 1
      let all = found.flatMap((f) => lines(f.text)).sort((a, b) => a.localeCompare(b))
      if (set.has("u")) all = [...new Set(all)]
      if (set.has("r")) all.reverse()
      all.forEach((l) => io.out(l))
    },
  },
  uniq: {
    group: "Text",
    summary: "drop repeated lines",
    usage: "uniq [-c] [file]",
    run(io) {
      const { set, rest } = flags(io.args)
      const found = inputs(io, rest)
      if (!found) return 1
      const runs: [string, number][] = []
      for (const l of lines(plain(found.flatMap((f) => lines(f.text)).map((l) => [span(l)])))) {
        const last = runs.at(-1)
        if (last?.[0] === l) last[1]++
        else runs.push([l, 1])
      }
      for (const [l, n] of runs) io.out(set.has("c") ? `${String(n).padStart(7)} ${l}` : l)
    },
  },
  echo: {
    group: "Text",
    summary: "print its arguments",
    usage: "echo [-n] [text ...]",
    details: ["Redirect it to make a file: echo hello > ~/notes/hello.txt"],
    run: (io) => io.out((io.args[0] === "-n" ? io.args.slice(1) : io.args).join(" ")),
  },
}

function slice(io: Io, cut: (all: string[], n: number) => string[]) {
  const args = [...io.args]
  let count = 10
  const at = args.findIndex((a) => a === "-n" || /^-\d+$/.test(a))
  if (at >= 0) count = Number(args[at] === "-n" ? args.splice(at, 2)[1] : args.splice(at, 1)[0].slice(1))
  if (!Number.isInteger(count) || count < 0) return io.fail("invalid number of lines")
  const found = inputs(io, args)
  if (!found) return 1
  found.forEach((f, i) => {
    if (found.length > 1) io.out(`${i ? "\n" : ""}==> ${f.name} <==`)
    cut(lines(f.text), count).forEach((l) => io.out(l))
  })
}
