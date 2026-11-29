// rmsh: runs a line against the file system and says what to print. No input
// is ever evaluated as code, and output is only text.
import { plain, readFile, span, type Command, type Io, type Session } from "./command"
import { fileCommands, textCommands } from "./files"
import { entries, glob, HOME, lookup, may, pretty, resolve, USER, write, type FsNode } from "./fs"
import { expand, parse, type Command as Parsed, type Word } from "./parse"
import { systemCommands, which } from "./system"
import type { Host, Line, Span } from "./types"

export const commands: Record<string, Command> = { ...fileCommands, ...textCommands, ...systemCommands }

const MAX_LINES = 2000

export interface Completion {
  text: string
  caret: number
  /** Shown when there is more than one way to go on. */
  options: string[]
}

export class Shell {
  readonly session: Session
  status = 0

  constructor(root: FsNode, host: Host, version: string) {
    const home = lookup(root, HOME).node ? HOME : "/"
    this.session = {
      root,
      host,
      cwd: home,
      history: [],
      env: {
        HOME,
        USER,
        SHELL: "/bin/rmsh",
        PATH: "/usr/local/bin:/usr/bin:/bin:/usr/games",
        TERM: "xterm-256color",
        LANG: "en_US.UTF-8",
        HOSTNAME: "rejectos",
        EDITOR: "nano",
        OS_VERSION: version,
        PWD: home,
        "?": "0",
      },
    }
  }

  prompt(): Line {
    return [span(`${USER}@rejectos`, "ok"), span(":"), span(pretty(this.session.cwd), "dir"), span("$ ")]
  }

  /** Runs one line and returns what it prints. */
  run(input: string): Line[] {
    const screen: Line[] = []
    const { history, env } = this.session
    // !! repeats the last command and !3 the third, as in bash.
    let missing = ""
    const line = input.replace(/!(!|\d+)/g, (event, which: string) => {
      const found = which === "!" ? history.at(-1) : history[Number(which) - 1]
      if (found === undefined) missing = event
      return found ?? event
    })
    if (missing) return [[span(`rmsh: ${missing}: event not found`, "err")]]
    if (!line.trim()) return screen
    if (line !== input) screen.push([span(line)])
    history.push(line)
    if (history.length > 500) history.shift()

    try {
      for (const step of parse(line)) {
        if ((step.join === "&&" && this.status !== 0) || (step.join === "||" && this.status === 0)) continue
        this.status = this.pipeline(step.pipeline, screen)
        env["?"] = String(this.status)
      }
    } catch (error) {
      this.status = 2
      env["?"] = "2"
      screen.push([span(`rmsh: ${error instanceof Error ? error.message : "error"}`, "err")])
    }
    return screen.length > MAX_LINES ? [[span(`(${screen.length - MAX_LINES} earlier lines dropped)`, "dim")], ...screen.slice(-MAX_LINES)] : screen
  }

  private words(words: Word[]) {
    return words.flatMap((word) => {
      const { value, wild } = expand(word, this.session.env)
      if (wild) return glob(this.session.root, this.session.cwd, value)
      // An unset variable on its own disappears; a quoted empty string stays.
      return value === "" && word.every((p) => p.quote === "") ? [] : [value]
    })
  }

  private pipeline(pipeline: Parsed[], screen: Line[]): number {
    let stdin: string | null = null
    let status = 0
    for (const [i, part] of pipeline.entries()) {
      const argv = this.words(part.words)
      const output: Line[] = []
      const tty = i === pipeline.length - 1 && !part.out
      const complain = (message: string) => {
        screen.push([span(message, "err")])
        return 1
      }
      const [name, ...args] = argv
      const io: Io = {
        ...this.session,
        name: name ?? "rmsh",
        args,
        stdin,
        tty,
        commands,
        out: (...parts) => {
          let current: Line = []
          output.push(current)
          for (const p of parts) {
            const s: Span = typeof p === "string" ? span(p) : p
            s.t.split("\n").forEach((t, n) => {
              if (n) output.push((current = []))
              current.push({ ...s, t })
            })
          }
        },
        fail: (message) => complain(`${name}: ${message}`),
      }

      if (part.in) {
        const file = expand(part.in, this.session.env).value
        const text = readFile({ ...io, name: "rmsh", fail: (m) => complain(`rmsh: ${m}`) }, file)
        if (text === null) {
          status = 1
          stdin = ""
          continue
        }
        io.stdin = text
      }

      const assignment = args.length === 0 ? /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(name ?? "") : null
      if (name === undefined) status = 0
      else if (assignment) {
        this.session.env[assignment[1]] = assignment[2].slice(0, 4000)
        status = 0
      } else if (Object.hasOwn(commands, name)) {
        status = commands[name].run(io) || 0
        this.session.cwd = io.cwd
      } else status = this.execute(io, complain)

      if (part.out) {
        const file = expand(part.out.file, this.session.env).value
        const error = write(this.session.root, resolve(this.session.cwd, file), plain(output), part.out.append)
        if (error) status = complain(`rmsh: ${file}: ${error}`)
        stdin = ""
      } else if (tty) screen.push(...output)
      else stdin = plain(output)
    }
    return status
  }

  /** Anything that is not built in: an executable that opens part of the OS. */
  private execute(io: Io, complain: (m: string) => number) {
    const found = which(io, io.name)
    if (found?.href) {
      io.out(`Opening ${found.href}`)
      io.host.open(found.href)
      return 0
    }
    if (io.name.includes("/")) {
      const at = lookup(io.root, resolve(io.cwd, io.name))
      complain(`rmsh: ${io.name}: ${at.error ?? (at.node?.children ? "Is a directory" : "Permission denied")}`)
      return at.error ? 127 : 126
    }
    complain(`rmsh: ${io.name}: command not found`)
    return 127
  }

  /** Tab: finish a command, variable or path before the caret. */
  complete(text: string, caret: number): Completion {
    const { root, cwd, env } = this.session
    const before = text.slice(0, caret)
    const raw = /(?:\\.|[^\s|;&<>\\])*$/.exec(before)![0]
    const word = raw.replace(/\\(.)/g, "$1")
    const head = before.slice(0, before.length - raw.length).trimEnd()
    const first = head === "" || /[|;&]$/.test(head)
    const slash = word.lastIndexOf("/") + 1
    let all: string[]
    if (word.startsWith("$")) all = Object.keys(env).map((k) => `$${k}`)
    else if ((first && !slash) || /(^|[|;&]\s*)(man|which|help)$/.test(head)) {
      const programs = (env.PATH ?? "").split(":").flatMap((dir) => entries(lookup(root, resolve(cwd, dir)).node ?? { owner: "root", mode: 0, mtime: "" }).map(([n]) => n))
      all = [...new Set([...Object.keys(commands), ...(first ? programs : [])])].sort()
    } else {
      const folder = word.slice(0, slash)
      const dir = lookup(root, resolve(cwd, folder || ".")).node
      all = dir && may(dir, 4) ? entries(dir, word.slice(slash).startsWith(".")).map(([n, node]) => `${folder}${n}${node.children ? "/" : ""}`) : []
    }
    const matches = all.filter((m) => m.startsWith(word))
    if (!matches.length) return { text, caret, options: [] }
    let common = matches[0]
    for (const m of matches) while (!m.startsWith(common)) common = common.slice(0, -1)
    const done = matches.length === 1
    const next = common.replace(/[\\ ]/g, "\\$&") + (done && !common.endsWith("/") ? " " : "")
    const start = before.length - raw.length
    return {
      text: text.slice(0, start) + next + text.slice(caret),
      caret: start + next.length,
      options: done || next.length > raw.length ? [] : matches.map((m) => m.slice(m.slice(0, -1).lastIndexOf("/") + 1)),
    }
  }
}
