// The terminal's command table. Pure functions over a small file tree, so
// output is always plain text and nothing typed is ever run as code.
export interface Node {
  name: string
  path: string
  href: string
  description: string
  children?: Node[]
}

export type Action = { kind: "open"; href: string } | { kind: "theme"; value: string } | { kind: "reboot" } | { kind: "clear" }

export interface Result {
  lines: string[]
  action?: Action
  cwd?: string
}

export const HELP = [
  "help              this list",
  "ls [dir]          list a folder",
  "cd <dir>          change folder (.. goes up, ~ goes home)",
  "pwd               print the current folder",
  "cat <file>        print what a file is about",
  "open <file|app>   open it in a window",
  "whoami            who runs this machine",
  "fetch             system summary",
  "theme <light|dark|system>",
  "history           commands typed so far",
  "clear             clear the screen",
  "reboot            restart RejectOS",
]

const HOME = "/home/liam"

function resolve(cwd: string, arg: string) {
  const raw = arg === "~" || arg === "" ? HOME : arg.startsWith("~/") ? HOME + arg.slice(1) : arg
  const parts = (raw.startsWith("/") ? raw : `${cwd}/${raw}`).split("/")
  const out: string[] = []
  for (const p of parts) {
    if (!p || p === ".") continue
    if (p === "..") out.pop()
    else out.push(p)
  }
  return `/${out.join("/")}`
}

function find(root: Node, path: string): Node | undefined {
  if (path === "/") return root
  let node: Node | undefined = root
  for (const part of path.slice(1).split("/")) {
    node = node?.children?.find((c) => c.name === part)
    if (!node) return undefined
  }
  return node
}

const pretty = (cwd: string) => (cwd.startsWith(HOME) ? `~${cwd.slice(HOME.length)}` : cwd)
export const prompt = (cwd: string) => `liam@rejectos:${pretty(cwd)}$`

export function run(input: string, cwd: string, root: Node, version: string, history: string[]): Result {
  const [cmd = "", ...rest] = input.trim().split(/\s+/)
  const arg = rest.join(" ")
  switch (cmd.toLowerCase()) {
    case "":
      return { lines: [] }
    case "help":
    case "man":
      return { lines: HELP }
    case "pwd":
      return { lines: [cwd] }
    case "ls":
    case "dir": {
      const node = find(root, resolve(cwd, arg || "."))
      if (!node) return { lines: [`ls: ${arg}: no such file or folder`] }
      if (!node.children) return { lines: [node.name] }
      return { lines: [node.children.map((c) => (c.children ? `${c.name}/` : c.name)).join("  ")] }
    }
    case "cd": {
      const path = resolve(cwd, arg)
      const node = find(root, path)
      if (!node) return { lines: [`cd: ${arg}: no such folder`] }
      if (!node.children) return { lines: [`cd: ${arg}: not a folder`] }
      return { lines: [], cwd: path }
    }
    case "cat":
    case "type": {
      if (!arg) return { lines: ["usage: cat <file>"] }
      const node = find(root, resolve(cwd, arg))
      if (!node) return { lines: [`cat: ${arg}: no such file`] }
      if (node.children) return { lines: [`cat: ${arg}: is a folder`] }
      return { lines: [node.description, `open ${arg} to read it in a window (${node.href})`] }
    }
    case "open": {
      if (!arg) return { lines: ["usage: open <file|app>"] }
      const node = find(root, resolve(cwd, arg)) ?? find(root, resolve("/bin", arg))
      if (!node) return { lines: [`open: ${arg}: not found`] }
      return { lines: [`opening ${node.href}`], action: { kind: "open", href: node.href } }
    }
    case "whoami":
      return { lines: ["liam (RejectModders), cybersecurity developer, Missouri"] }
    case "fetch":
    case "neofetch":
      return {
        lines: [
          "liam@rejectos",
          "-------------",
          `OS: RejectOS ${version}`,
          "Shell: rmsh",
          "WM: rmwm",
          "Theme: Signal Red",
          "Founder of: VulnRadar, WSLATL LLC",
        ],
      }
    case "theme":
      if (!["light", "dark", "system"].includes(arg)) return { lines: ["usage: theme <light|dark|system>"] }
      return { lines: [`theme set to ${arg}`], action: { kind: "theme", value: arg } }
    case "history":
      return { lines: history.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`) }
    case "clear":
      return { lines: [], action: { kind: "clear" } }
    case "reboot":
      return { lines: ["rebooting..."], action: { kind: "reboot" } }
    case "echo":
      return { lines: [arg] }
    case "date":
      return { lines: [new Date().toString()] }
    case "sudo":
      return { lines: ["liam is not in the sudoers file. Nice try though."] }
    case "admin":
      return { lines: ["There is no admin panel. There never was. This is a portfolio."] }
    case "exit":
      return { lines: ["There is no escape. Close the window instead."] }
    default:
      return { lines: [`${cmd}: command not found. Type help.`] }
  }
}
