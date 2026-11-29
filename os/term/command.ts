// What every command is given, and the helpers they share.
import type { FsNode } from "./fs"
import { join, lookup, may, resolve } from "./fs"
import type { Colour, Host, Line, Span } from "./types"

export interface Session {
  root: FsNode
  cwd: string
  env: Record<string, string>
  history: string[]
  host: Host
}

export interface Io extends Session {
  name: string
  args: string[]
  /** Input from a pipe or a redirect, if any. */
  stdin: string | null
  /** True when output goes straight to the screen. */
  tty: boolean
  out(...parts: (string | Span)[]): void
  /** Prints "name: message" as an error and returns exit status 1. */
  fail(message: string): number
  /** The table of commands, for help, man and which. */
  commands: Record<string, Command>
}

export interface Command {
  group: "Files" | "Text" | "System" | "RejectOS" | "Fun"
  summary: string
  usage: string
  details?: string[]
  run(io: Io): number | void
}

export const span = (t: string, c?: Colour, href?: string): Span => ({ t, c, href })

/** Splits "-la" style flags from the rest. "--" ends the flags. */
export function flags(args: string[]) {
  const set = new Set<string>()
  const rest: string[] = []
  let done = false
  for (const a of args) {
    if (!done && a === "--") done = true
    else if (!done && /^-[a-zA-Z0-9]+$/.test(a)) for (const f of a.slice(1)) set.add(f)
    else rest.push(a)
  }
  return { set, rest }
}

/** Reads a file for a command, reporting why when it cannot. */
export function readFile(io: Io, path: string): string | null {
  const found = lookup(io.root, resolve(io.cwd, path))
  const error = found.error ?? (found.node!.children ? "Is a directory" : may(found.node!, 4) ? undefined : "Permission denied")
  if (error) {
    io.fail(`${path}: ${error}`)
    return null
  }
  return found.node!.text ?? ""
}

/** The named files, or the pipe when none are named. Null entries were reported. */
export function inputs(io: Io, paths: string[]): { name: string; text: string }[] | null {
  if (!paths.length) {
    if (io.stdin === null) {
      io.fail("missing file operand")
      return null
    }
    return [{ name: "", text: io.stdin }]
  }
  return paths.flatMap((name) => {
    const text = readFile(io, name)
    return text === null ? [] : [{ name, text }]
  })
}

/** Text to lines, without the empty one a final newline would add. */
export const lines = (text: string) => (text === "" ? [] : text.replace(/\n$/, "").split("\n"))

export const plain = (output: Line[]) => output.map((l) => l.map((s) => s.t).join("")).join("\n") + (output.length ? "\n" : "")

/** Every path under a folder the visitor may open, folder first. */
export function* walk(root: FsNode, path: string, shown: string): Generator<{ path: string; shown: string; node: FsNode }> {
  const node = lookup(root, path).node
  if (!node) return
  yield { path, shown, node }
  if (!node.children || !may(node, 4) || !may(node, 1)) return
  for (const name of Object.keys(node.children).sort()) {
    yield* walk(root, join(path, name), `${shown.replace(/\/$/, "")}/${name}`)
  }
}
