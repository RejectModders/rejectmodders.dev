// A small in memory file system with owners and permission bits. The visitor
// is the user "liam": site files are read only, the home folder, ~/notes and
// /tmp accept new files for the length of the session.

export interface FsNode {
  /** Present on folders. */
  children?: Record<string, FsNode>
  text?: string
  /** The page of the OS this entry stands for. */
  href?: string
  owner: "liam" | "root"
  /** Permission bits, such as 0o644. */
  mode: number
  /** YYYY-MM-DD, or a full ISO time for files made in the session. */
  mtime: string
}

export const USER = "liam"
export const HOME = "/home/liam"

export function resolve(cwd: string, path: string) {
  const raw = path === "~" ? HOME : path.startsWith("~/") ? HOME + path.slice(1) : path
  const out: string[] = []
  for (const part of (raw.startsWith("/") ? raw : `${cwd}/${raw}`).split("/")) {
    if (!part || part === ".") continue
    if (part === "..") out.pop()
    else out.push(part)
  }
  return `/${out.join("/")}`
}

export const basename = (path: string) => path.slice(path.lastIndexOf("/") + 1) || "/"
export const dirname = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/"
export const join = (dir: string, name: string) => `${dir === "/" ? "" : dir}/${name}`
export const pretty = (path: string) => (path === HOME || path.startsWith(`${HOME}/`) ? `~${path.slice(HOME.length)}` : path)

/** 4 read, 2 write, 1 enter or run. */
export const may = (node: FsNode, bit: 4 | 2 | 1) => Boolean(node.mode & (node.owner === USER ? bit << 6 : bit))

export type Found = { node: FsNode; error?: never } | { node?: never; error: string }

export function lookup(root: FsNode, path: string): Found {
  let node = root
  for (const part of path.split("/").filter(Boolean)) {
    if (!node.children) return { error: "Not a directory" }
    if (!may(node, 1)) return { error: "Permission denied" }
    if (!Object.hasOwn(node.children, part)) return { error: "No such file or directory" }
    node = node.children[part]
  }
  return { node }
}

export function entries(dir: FsNode, hidden = false) {
  return Object.entries(dir.children ?? {})
    .filter(([name]) => hidden || !name.startsWith("."))
    .sort(([a], [b]) => a.localeCompare(b))
}

export const size = (node: FsNode) => (node.children ? 4096 : new TextEncoder().encode(node.text ?? "").length)

export function modeString(node: FsNode) {
  const sticky = Boolean(node.mode & 0o1000)
  let out = node.children ? "d" : "-"
  for (let shift = 6; shift >= 0; shift -= 3) {
    const bits = node.mode >> shift
    out += `${bits & 4 ? "r" : "-"}${bits & 2 ? "w" : "-"}${shift === 0 && sticky ? "t" : bits & 1 ? "x" : "-"}`
  }
  return out
}

/** The folder a new entry would go into, if it may. */
function container(root: FsNode, path: string): Found {
  const found = lookup(root, dirname(path))
  if (found.error !== undefined) return found
  if (!found.node.children) return { error: "Not a directory" }
  return may(found.node, 2) ? found : { error: "Permission denied" }
}

/** Writes a file. Returns an error message, or null. */
export function write(root: FsNode, path: string, text: string, append = false): string | null {
  // A very large buffer would only slow this tab down.
  if (text.length > 200_000) return "File too large"
  const existing = lookup(root, path).node
  if (existing) {
    if (existing.children) return "Is a directory"
    if (!may(existing, 2)) return "Permission denied"
    const next = append ? (existing.text ?? "") + text : text
    if (next.length > 200_000) return "File too large"
    existing.text = next
    existing.mtime = new Date().toISOString()
    return null
  }
  const dir = container(root, path)
  if (dir.error !== undefined) return dir.error
  const name = basename(path)
  if (name === "__proto__") return "Invalid argument"
  dir.node.children![name] = { text, owner: USER, mode: 0o644, mtime: new Date().toISOString() }
  return null
}

export function mkdir(root: FsNode, path: string): string | null {
  if (lookup(root, path).node) return "File exists"
  const dir = container(root, path)
  if (dir.error !== undefined) return dir.error
  const name = basename(path)
  if (name === "__proto__") return "Invalid argument"
  dir.node.children![name] = { children: {}, owner: USER, mode: 0o755, mtime: new Date().toISOString() }
  return null
}

export function remove(root: FsNode, path: string, recursive: boolean): string | null {
  const found = lookup(root, path)
  if (found.error !== undefined) return found.error
  if (found.node.children && !recursive) return "Is a directory"
  const dir = container(root, path)
  if (dir.error !== undefined) return dir.error
  // Site files are read only even inside a folder that accepts new ones.
  if (!may(found.node, 2)) return "Permission denied"
  delete dir.node.children![basename(path)]
  return null
}

/** Expands * and ? against the tree. A pattern that matches nothing stays as typed. */
export function glob(root: FsNode, cwd: string, pattern: string): string[] {
  const absolute = pattern.startsWith("/")
  let matches: [path: string, shown: string][] = [[absolute ? "/" : cwd, absolute ? "" : "."]]
  for (const part of pattern.split("/").filter(Boolean)) {
    const wild = /[*?]/.test(part)
    const test = new RegExp(`^${part.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`)
    matches = matches.flatMap(([path, shown]) => {
      const dir = lookup(root, path).node
      const names = !wild
        ? [part]
        : dir?.children && may(dir, 4)
          ? entries(dir, part.startsWith(".")).map(([n]) => n).filter((n) => test.test(n))
          : []
      return names.map((n): [string, string] => [resolve(path, n), shown === "." ? n : `${shown}/${n}`])
    })
  }
  const found = matches.filter(([path]) => lookup(root, path).node).map(([, shown]) => shown)
  return found.length ? found : [pattern]
}
