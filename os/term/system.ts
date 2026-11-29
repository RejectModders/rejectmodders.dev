// Commands about the machine, the open windows and the shell itself, plus a
// few that are only here for fun.
import { plural } from "@/lib/plural"
import { flags, span, type Command, type Io } from "./command"
import { lookup, resolve, USER } from "./fs"
import type { Process, Span } from "./types"

export const duration = (seconds: number) => {
  const s = Math.floor(seconds)
  const [h, m] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60)]
  return h ? `${h}h ${m}m` : m ? `${m}m ${s % 60}s` : `${s}s`
}

export const stateName: Record<Process["state"], string> = { front: "front", open: "open", min: "minimised" }

// ASCII only, so the columns line up in the web font.
const LOGO = [
  "##############",
  "##          ##",
  "##  ######  ##",
  "##  ##  ##  ##",
  "##  ####    ##",
  "##  ##  ##  ##",
  "##          ##",
  "##############",
]

function neofetch(io: Io) {
  const look = io.host.look({})
  const rows: [string, string][] = [
    ["OS", `RejectOS ${io.env.OS_VERSION}`],
    ["Host", "your browser tab"],
    ["Uptime", duration(io.host.uptime())],
    ["Shell", "rmsh"],
    ["WM", "rmwm"],
    ["Windows", String(io.host.processes().length)],
    ["Viewport", io.host.viewport()],
    ["Terminal", `${look.scheme}, ${look.size}px`],
    ["Owner", "Liam Henry (RejectModders)"],
    ["Runs", "WSLATL LLC and VulnRadar"],
  ]
  const title: (string | Span)[] = [span(USER, "hi"), "@", span("rejectos", "hi")]
  const info: (string | Span)[][] = [title, ["---------------"], ...rows.map(([k, v]) => [span(k, "hi"), `: ${v}`])]
  // On a narrow screen the logo goes above the facts.
  if (io.host.columns() < 54) {
    LOGO.forEach((l) => io.out(span(l, "err")))
    info.forEach((i) => io.out(...i))
    return
  }
  for (let i = 0; i < Math.max(LOGO.length, info.length); i++) {
    io.out(span((LOGO[i] ?? "").padEnd(LOGO[0].length), "err"), "   ", ...(info[i] ?? []))
  }
}

/** Finds what a command name would run: a built in or an executable on PATH. */
export function which(io: Io, name: string): { path: string; href?: string } | null {
  const paths = name.includes("/") ? [resolve(io.cwd, name)] : (io.env.PATH ?? "").split(":").map((dir) => resolve(dir || io.cwd, name))
  for (const path of paths) {
    const node = lookup(io.root, path).node
    if (node && !node.children && node.mode & 0o111) return { path, href: node.href }
  }
  return null
}

function opener(io: Io) {
  const target = io.args[0]
  if (!target) return io.fail("usage: open <file | folder | app | address>")
  if (/^(https?:\/\/|mailto:)/.test(target)) {
    io.out(`Opening ${target} in a new tab`)
    return io.host.openUrl(target)
  }
  const path = resolve(io.cwd, target)
  const found = lookup(io.root, path)
  const href = found.node?.href ?? which(io, target)?.href
  if (href) {
    io.out(`Opening ${href}`)
    return io.host.open(href)
  }
  // A bare domain such as vulnradar.dev is an address too.
  if (!found.node && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(\/\S*)?$/i.test(target)) {
    io.out(`Opening https://${target} in a new tab`)
    return io.host.openUrl(`https://${target}`)
  }
  return io.fail(`${target}: ${found.node ? "no application can open this file" : found.error}`)
}

function man(io: Io) {
  const name = io.args[0]
  if (!name) return io.fail("What manual page do you want?")
  const c = Object.hasOwn(io.commands, name) ? io.commands[name] : undefined
  if (!c) return io.fail(`No manual entry for ${name}`)
  const page = [
    [span("NAME", "hi")],
    [span(`       ${name}: ${c.summary}`)],
    [span("")],
    [span("SYNOPSIS", "hi")],
    [span(`       ${c.usage}`)],
    ...(c.details ? [[span("")], [span("DESCRIPTION", "hi")], ...c.details.map((d) => [span(`       ${d}`)])] : []),
    [span("")],
    [span("RejectOS manual", "dim")],
  ]
  if (!io.tty) return page.forEach((l) => io.out(...l))
  io.host.program({ type: "less", title: `man ${name}`, lines: page })
}

function help(io: Io) {
  if (io.args.length) return man(io)
  const groups = new Map<string, [string, Command][]>()
  for (const entry of Object.entries(io.commands)) {
    const group = groups.get(entry[1].group) ?? []
    groups.set(entry[1].group, [...group, entry])
  }
  io.out("rmsh, the RejectOS shell. ", span("man <command>", "hi"), " explains one command.")
  for (const [group, list] of groups) {
    io.out("")
    io.out(span(group, "hi"))
    const width = Math.max(...list.map(([n]) => n.length)) + 2
    for (const [name, c] of list) if (group !== "Fun") io.out(`  ${name.padEnd(width)}${c.summary}`)
    if (group === "Fun") io.out(span("  A few things are hidden. Look around.", "dim"))
  }
  io.out("")
  io.out("Pipes, > and >> work. Tab completes, Up and Down walk the history, Ctrl+R searches it.")
  io.out("Games start by name: try ", span("snake", "exec"), " or ", span("ls /usr/games", "exec"), ".")
}

const FORTUNES = [
  "If you can't read the code, why would you trust it?",
  "It works on my machine, which is this browser tab.",
  "A scanner that tells you nothing useful is just a progress bar.",
  "Back up first. Then be brave.",
  "The bug is in the part you were sure about.",
  "Ship it, then watch the logs.",
]

const TRAIN = [
  "      ====        ________                ___________",
  "  _D _|  |_______/        \\__I_I_____===__|_________|",
  "   |(_)---  |   H\\________/ |   |        =|___ ___|",
  "   /     |  |   H  |  |     |   |         ||_| |_||",
  "  |      |  |   H  |__--------------------| [___] |",
  "  | ________|___H__/__|_____/[][]~\\_______|       |",
  "  |/ |   |-----------I_____I [][] []  D   |=======|__",
  "__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__",
  " |/-=|___|=    ||    ||    ||    |_____/~\\___/",
  "  \\_/      \\O=====O=====O=====O_/      \\_/",
]

export const systemCommands: Record<string, Command> = {
  help: { group: "System", summary: "list the commands", usage: "help [command]", run: help },
  man: { group: "System", summary: "read the manual for a command", usage: "man command", run: man },
  clear: { group: "System", summary: "clear the screen", usage: "clear", details: ["Ctrl+L does the same."], run: (io) => io.host.clear() },
  history: {
    group: "System",
    summary: "show the commands typed so far",
    usage: "history",
    run: (io) => io.history.forEach((h, i) => io.out(`${String(i + 1).padStart(5)}  ${h}`)),
  },
  exit: { group: "System", summary: "close this terminal tab", usage: "exit", details: ["Ctrl+D on an empty line does the same."], run: (io) => io.host.exit() },
  whoami: {
    group: "System",
    summary: "print the current user",
    usage: "whoami",
    run: (io) => io.out(USER),
  },
  id: { group: "System", summary: "print user and group ids", usage: "id", run: (io) => io.out(`uid=1000(${USER}) gid=1000(${USER}) groups=1000(${USER}),27(visitors)`) },
  hostname: { group: "System", summary: "print the host name", usage: "hostname", run: (io) => io.out("rejectos") },
  uname: {
    group: "System",
    summary: "print system information",
    usage: "uname [-a]",
    run(io) {
      io.out(flags(io.args).set.has("a") ? `RejectOS rejectos ${io.env.OS_VERSION}-rm RejectOS browser/js GNU-less` : "RejectOS")
    },
  },
  date: { group: "System", summary: "print the date and time", usage: "date", run: (io) => io.out(new Date().toString()) },
  uptime: {
    group: "System",
    summary: "how long this session has been up",
    usage: "uptime",
    run: (io) => io.out(`up ${duration(io.host.uptime())}, 1 user, ${plural(io.host.processes().length, "window")} open`),
  },
  env: {
    group: "System",
    summary: "print the environment",
    usage: "env",
    run: (io) => Object.entries(io.env).forEach(([k, v]) => io.out(`${k}=${v}`)),
  },
  export: {
    group: "System",
    summary: "set an environment variable",
    usage: "export NAME=value ...",
    run(io) {
      if (!io.args.length) return Object.entries(io.env).forEach(([k, v]) => io.out(`declare -x ${k}="${v}"`))
      let status = 0
      for (const a of io.args) {
        const m = /^([A-Za-z_]\w*)(?:=([\s\S]*))?$/.exec(a)
        if (!m) status = io.fail(`'${a}': not a valid identifier`)
        else if (m[2] !== undefined) io.env[m[1]] = m[2].slice(0, 4000)
      }
      return status
    },
  },
  unset: { group: "System", summary: "remove an environment variable", usage: "unset NAME ...", run: (io) => io.args.forEach((a) => delete io.env[a]) },
  which: {
    group: "System",
    summary: "show where a command lives",
    usage: "which name ...",
    run(io) {
      let status = 0
      for (const a of io.args) {
        const path = which(io, a)?.path
        if (path) io.out(path)
        else if (Object.hasOwn(io.commands, a)) io.out(`${a}: shell built-in command`)
        else status = 1
      }
      return status
    },
  },
  ps: {
    group: "System",
    summary: "list the open windows as processes",
    usage: "ps",
    run(io) {
      io.out(span("  PID STATE      TIME     COMMAND", "hi"))
      for (const p of io.host.processes()) {
        io.out(`${String(p.pid).padStart(5)} ${stateName[p.state].padEnd(10)} ${duration(p.seconds).padEnd(8)} ${p.href}`)
      }
    },
  },
  top: {
    group: "System",
    summary: "watch the open windows live",
    usage: "top",
    details: ["Arrows choose a window, Enter brings it forward, k closes it, q quits.", "NODES counts the elements each window holds."],
    run(io) {
      if (!io.tty) return systemCommands.ps.run(io)
      io.host.program({ type: "top" })
    },
  },
  htop: {
    group: "System",
    summary: "the same as top",
    usage: "htop",
    run: (io) => systemCommands.top.run(io),
  },
  kill: {
    group: "System",
    summary: "close a window by its process id",
    usage: "kill pid ...",
    run(io) {
      if (!io.args.length) return io.fail("usage: kill pid ...")
      let status = 0
      for (const a of io.args.filter((x) => !x.startsWith("-"))) {
        if (!io.host.kill(Number(a))) status = io.fail(`(${a}): No such process`)
      }
      return status
    },
  },
  neofetch: { group: "RejectOS", summary: "system summary with a logo", usage: "neofetch", run: neofetch },
  open: {
    group: "RejectOS",
    summary: "open a file, folder, app or address",
    usage: "open <file | folder | app | address>",
    details: ["Pages of this site open as windows. Other addresses open in a new tab.", "Examples: open about.md, open music, open ., open https://vulnradar.dev"],
    run: opener,
  },
  theme: {
    group: "RejectOS",
    summary: "switch the desktop theme",
    usage: "theme <light | dark | system>",
    run(io) {
      const value = io.args[0]
      if (value !== "light" && value !== "dark" && value !== "system") return io.fail("usage: theme <light | dark | system>")
      io.host.theme(value)
      io.out(`Theme set to ${value}`)
    },
  },
  colors: {
    group: "RejectOS",
    summary: "choose the terminal colour scheme",
    usage: "colors [signal | amber | green | paper]",
    run(io) {
      const wanted = io.args[0]
      const now = io.host.look(wanted ? { scheme: wanted } : {}).scheme
      if (wanted && now !== wanted) return io.fail(`unknown scheme '${wanted}'`)
      io.out(`Colour scheme: ${now}`)
    },
  },
  fontsize: {
    group: "RejectOS",
    summary: "set the terminal text size",
    usage: "fontsize [11 to 22]",
    run(io) {
      const wanted = Number(io.args[0])
      if (io.args[0] && !Number.isInteger(wanted)) return io.fail("usage: fontsize [11 to 22]")
      io.out(`Font size: ${io.host.look(io.args[0] ? { size: wanted } : {}).size}px`)
    },
  },
  reboot: { group: "RejectOS", summary: "restart RejectOS", usage: "reboot", run: (io) => io.host.reboot() },
  // On its own, sudo asks for the owner's password on the real sign in page.
  sudo: {
    group: "Fun",
    summary: "run a command as someone more important",
    usage: "sudo [command]",
    run(io) {
      if (io.args.join(" ") === "make me a sandwich") return io.out("Okay. One sandwich, coming up.")
      if (io.args.length === 0 || io.args.join(" ") === "-i") {
        io.out("[sudo] password required. Opening the sign in for the owner.")
        io.host.open("/admin")
        return
      }
      io.out(span(`${USER} is not in the sudoers file. This incident will be forgotten immediately.`, "warn"))
      return 1
    },
  },
  su: { group: "Fun", summary: "switch user", usage: "su", run: (io) => io.fail("Authentication failure. root does not take visitors.") },
  ping: {
    group: "Fun",
    summary: "check a host",
    usage: "ping host",
    run: (io) => io.fail(`${io.args[0] ?? "host"}: this shell has no network of its own. Use open to visit an address.`),
  },
  curl: { group: "Fun", summary: "fetch an address", usage: "curl address", run: (io) => io.fail("this shell has no network of its own. Try: open <address>") },
  vim: {
    group: "Fun",
    summary: "the other editor",
    usage: "vim",
    run: (io) => io.out("vim is not installed. On the bright side, you can always leave nano with Ctrl+X."),
  },
  make: {
    group: "Fun",
    summary: "build things",
    usage: "make target",
    run(io) {
      if (io.args[0] === "coffee") return io.out("make: *** No rule to make target 'coffee'. This machine is a browser tab, not a kettle.")
      return io.fail(io.args[0] ? `*** No rule to make target '${io.args[0]}'. Stop.` : "*** No targets specified and no makefile found. Stop.")
    },
  },
  fortune: { group: "Fun", summary: "a line of wisdom", usage: "fortune", run: (io) => io.out(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]) },
  sl: {
    group: "Fun",
    summary: "you meant ls",
    usage: "sl",
    run(io) {
      TRAIN.forEach((l) => io.out(l))
      io.out(span("You meant ls. The train does not mind.", "dim"))
    },
  },
  isitpink: {
    group: "Fun",
    summary: "answer the only question",
    usage: "isitpink [colour]",
    run(io) {
      const colour = io.args.join(" ").toLowerCase() || "this"
      const yes = /pink|rose|fuchsia|magenta|salmon|#f(f)?[0-9a-f]?[89a-f]/.test(colour)
      io.out(yes ? span("Yes. Very pink.", "hi") : span(`No, ${colour} is not pink.`, "dim"))
      if (yes) io.host.egg("pink")
      io.out("The real thing lives at ", span("https://is-it.pink", undefined, "https://is-it.pink"))
      return yes ? 0 : 1
    },
  },
  cowsay: {
    group: "Fun",
    summary: "a cow says it",
    usage: "cowsay [text]",
    run(io) {
      const text = (io.args.join(" ") || io.stdin?.trim() || "moo").split("\n").join(" ").slice(0, 60)
      const edge = "".padEnd(text.length + 2, "_")
      for (const l of [` ${edge}`, `< ${text} >`, ` ${edge.replace(/_/g, "=")}`, "        \\   ^__^", "         \\  (oo)\\_______", "            (__)\\       )\\/\\", "                ||----w |", "                ||     ||"]) io.out(l)
    },
  },
  cmatrix: {
    group: "Fun",
    summary: "follow the white rabbit",
    usage: "cmatrix",
    run(io) {
      const glyphs = "01<>[]{}#$%&*+=;:"
      const width = Math.min(io.host.columns(), 72)
      for (let row = 0; row < 12; row++) {
        let line = ""
        for (let i = 0; i < width; i++) line += (i * 7 + row * 3) % 5 === 0 ? " " : glyphs[Math.floor(Math.random() * glyphs.length)]
        io.out(span(line, "ok"))
      }
      io.out(span("Wake up, visitor.", "dim"))
    },
  },
  panic: {
    group: "Fun",
    summary: "do not run this",
    usage: "panic",
    details: ["A joke. Nothing is harmed."],
    run: (io) => io.host.egg("panic"),
  },
  arcade: {
    group: "Fun",
    summary: "insert a coin",
    usage: "arcade",
    run(io) {
      io.out("Coin accepted. Look at your wallpaper.")
      io.host.egg("arcade")
    },
  },
  true: { group: "System", summary: "do nothing, successfully", usage: "true", run: () => 0 },
  false: { group: "System", summary: "do nothing, unsuccessfully", usage: "false", run: () => 1 },
}
