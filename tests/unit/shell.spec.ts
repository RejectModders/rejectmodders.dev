import { expect, test } from "@playwright/test"
import { terminalFiles } from "../../lib/terminal-files"
import { Shell } from "../../os/term/shell"
import type { Host, Program } from "../../os/term/types"

function boot() {
  const opened: string[] = []
  const eggs: string[] = []
  const programs: Program[] = []
  const host: Host = {
    open: (href) => opened.push(href),
    openUrl: (url) => opened.push(url),
    processes: () => [{ pid: 101, name: "Home", href: "/", state: "front", seconds: 5, nodes: 3 }],
    kill: (pid) => pid === 101,
    theme: () => {},
    look: () => ({ size: 14, scheme: "signal" }),
    program: (p) => programs.push(p),
    reboot: () => {},
    egg: (name) => eggs.push(name),
    clear: () => {},
    exit: () => {},
    columns: () => 80,
    viewport: () => "1440x900",
    uptime: () => 61,
  }
  const shell = new Shell(terminalFiles(), host, "2.0.0")
  const run = (line: string) => shell.run(line).map((l) => l.map((s) => s.t).join("")).join("\n")
  return { shell, run, opened, programs, eggs }
}

test("moves around and lists with real looking permissions", () => {
  const { run } = boot()
  expect(run("pwd")).toBe("/home/liam")
  expect(run("cd projects && pwd")).toBe("/home/liam/projects")
  expect(run("cd - ")).toBe("/home/liam")
  expect(run("ls")).toContain("about.md")
  expect(run("ls")).not.toContain(".secret")
  expect(run("ls -a")).toContain(".secret")
  expect(run("ls -l about.md")).toMatch(/^-r--r--r--  1 liam liam +\d+ [A-Z][a-z]{2} .\d \d\d:\d\d about\.md$/)
  expect(run("ls -l /")).toContain("drwxrwxrwt")
  expect(run("tree projects")).toContain("|-- vulnradar.md")
  // Everything the shell draws itself lines up in a fixed width font.
  expect(run("tree /; neofetch; sl; cowsay hi")).toMatch(/^[\x20-\x7e\n]*$/)
  expect(run("find . -name 'vulnradar*' -type f")).toContain("./projects/vulnradar-cli.md")
})

test("pipes, redirects, variables, globs and chaining", () => {
  const { run } = boot()
  expect(Number(run("cat about.md | grep -i liam | wc -l"))).toBeGreaterThan(0)
  expect(run("echo one > t.txt; echo two >> t.txt; cat t.txt")).toBe("one\ntwo")
  expect(run("sort -r < t.txt | head -n 1")).toBe("two")
  expect(run("tail -n 1 t.txt")).toBe("two")
  expect(run(`export A=pink; echo "$A \${A}" '$A' \\$A $NOPE end`)).toBe("pink pink $A $A end")
  expect(run("false || echo no && echo yes; true || echo never")).toBe("no\nyes")
  expect(run("false; echo $?")).toBe("1")
  expect(run("ls projects/vulnradar*")).toContain("projects/vulnradar-cli.md")
  expect(run("grep -rn 'Laravel' ventures")).toMatch(/ventures\/wslatl\.md:\d+:/)
  expect(run("!!")).toContain("grep -rn")
})

test("site files and system files cannot be changed or read by a visitor", () => {
  const { run } = boot()
  expect(run("echo x > about.md")).toContain("Permission denied")
  expect(run("rm about.md")).toContain("Permission denied")
  expect(run("rm -rf projects")).toContain("Permission denied")
  expect(run("touch /etc/x")).toContain("Permission denied")
  expect(run("cat /etc/shadow")).toContain("Permission denied")
  expect(run("cd /root; pwd")).toContain("Permission denied")
  expect(run("rm -rf /")).toContain("nice try")
  expect(run("echo ok > /tmp/a && cat /tmp/a")).toBe("ok")
})

test("nothing typed is run as code, and odd names are only names", () => {
  const { run } = boot()
  expect(run("echo $(whoami) `id`")).toBe("$(whoami) `id`")
  expect(run("constructor")).toContain("command not found")
  expect(run("cat __proto__")).toContain("No such file")
  expect(run("echo x > __proto__")).toContain("Invalid argument")
  expect(run("echo [$constructor]")).toBe("[]")
  expect(run("man toString")).toContain("No manual entry")
  expect(run("| ls")).toContain("syntax error")
  expect(run("echo 'open")).toContain("unexpected EOF")
  expect(run("sudo rm x")).toContain("sudoers")
})

test("Tab completes commands, paths and variables", () => {
  const { shell } = boot()
  const tab = (text: string) => shell.complete(text, text.length)
  expect(tab("neof").text).toBe("neofetch ")
  expect(tab("cat ab").text).toBe("cat about.md ")
  expect(tab("cd proj").text).toBe("cd projects/")
  expect(tab("ls | wc -l; cat /etc/mot").text).toBe("ls | wc -l; cat /etc/motd ")
  expect(tab("echo $HOS").text).toBe("echo $HOSTNAME ")
  expect(tab("cat projects/vulnradar").options).toContain("vulnradar-cli.md")
  expect(tab("man gre").text).toBe("man grep ")
})

test("programs, windows and addresses are handed to the terminal", () => {
  const { run, opened, programs } = boot()
  run("open about.md; open music; snake; open vulnradar.dev; open https://wslatl.com; open .")
  expect(opened).toEqual(["/about", "/music", "/games/snake", "https://vulnradar.dev", "https://wslatl.com", "/files/home/liam"])
  run("man ls; nano ~/notes/a.txt; top; cat about.md | less")
  expect(programs.map((p) => p.type)).toEqual(["less", "nano", "top", "less"])
  expect(run("ps")).toContain("101 front")
  expect(run("kill 999")).toContain("No such process")
  expect(run("neofetch")).toContain("RejectOS 2.0.0")
})

test("every command has a summary and a usage line", () => {
  const { run } = boot()
  expect(run("help")).toContain("grep")
  expect(run("man man | cat")).toContain("SYNOPSIS")
  expect(run("which ls snake")).toContain("/usr/games/snake")
})

test("the hidden things are only ever pretend", () => {
  const { run, eggs } = boot()
  expect(run("rm /")).toContain("nice try")
  expect(eggs).toEqual([])
  expect(run("rm -rf /")).toContain("nice try")
  expect(run("ls")).toContain("about.md")
  run("panic; arcade; isitpink pink; isitpink blue")
  expect(eggs).toEqual(["panic", "panic", "arcade", "pink"])
  expect(run("cat ~/.arcade")).toContain("up up down down")
  expect(run("calculator; open paint; ls /bin")).toContain("tasks")
})
