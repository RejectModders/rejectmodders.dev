// What the shell prints and what it asks of the terminal around it. Output is
// always plain text spans; nothing is ever treated as markup.

export type Colour = "dir" | "exec" | "err" | "dim" | "hi" | "ok" | "warn"

export interface Span {
  t: string
  c?: Colour
  /** A page of this site, or an address to open in a new tab. */
  href?: string
}
export type Line = Span[]

export interface Process {
  pid: number
  name: string
  href: string
  state: "front" | "open" | "min"
  /** Seconds since the window opened. */
  seconds: number
  /** Elements the window holds: a real measure of its weight. */
  nodes: number
}

/** Programs that take over the whole terminal. */
export type Program =
  | { type: "less"; title: string; lines: Line[] }
  | { type: "nano"; path: string; text: string; readonly: boolean }
  | { type: "top" }

export interface Host {
  /** Open a page of this site as a window. */
  open(href: string): void
  /** Open another site in a new tab. */
  openUrl(url: string): void
  processes(): Process[]
  kill(pid: number): boolean
  theme(value: "light" | "dark" | "system"): void
  /** Terminal appearance. Returns what is in force afterwards. */
  look(change: { size?: number; scheme?: string }): { size: number; scheme: string }
  program(program: Program): void
  reboot(): void
  /** Sets off one of the hidden things. */
  egg(name: "arcade" | "pink" | "panic"): void
  clear(): void
  exit(): void
  /** Width of the terminal in characters. */
  columns(): number
  viewport(): string
  /** Seconds since the page loaded. */
  uptime(): number
}
