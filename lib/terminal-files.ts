// The terminal's disk, built on the server: the same tree Files shows, with
// each page's text as a real file, plus the system files a machine has.
import { contributions } from "@/content/contributions"
import { hire } from "@/content/hire"
import { playlist } from "@/content/music"
import { profile } from "@/content/profile"
import { resume } from "@/content/resume"
import { skillGroups } from "@/content/skills"
import { timeline } from "@/content/timeline"
import { youtube } from "@/content/youtube"
import type { ResumeEntry } from "@/content/schema"
import { WELCOME_NOTES } from "@/os/notes-welcome"
import { bootLog } from "@/os/shell/boot-log"
import type { FsNode } from "@/os/term/fs"
import { commands } from "@/os/term/shell"
import { securityHeaders } from "./headers"
import { apps, findRoute, friends, getGame, getProject, getVenture, vfs, type VfsNode } from "./registry"
import { OS_NAME, OS_VERSION } from "./site"

const text = (...parts: (string | false | undefined)[]) => `${parts.filter((p) => p !== false && p !== undefined).join("\n")}\n`
const bullets = (items: string[]) => items.map((i) => `- ${i}`).join("\n")
const entry = (e: ResumeEntry) =>
  text(`${e.title}${e.org && `, ${e.org}`}${e.period && ` (${e.period})`}`, e.bullets && bullets(e.bullets))

function page(href: string): string {
  const { numbers } = profile
  const project = href.startsWith("/projects/") ? getProject(href.slice(10)) : undefined
  if (project) {
    return text(
      `# ${project.name}`, "", project.summary, "", project.description.join("\n\n"), "", bullets(project.highlights), "",
      `Status:     ${project.status}`, `Started:    ${project.started}`, `Built with: ${project.languages.join(", ")}`,
      project.license && `Licence:    ${project.license}`,
      ...Object.values(project.links),
      ...(project.packages?.map((p) => p.href) ?? []),
    )
  }
  const venture = href.startsWith("/ventures/") ? getVenture(href.slice(10)) : undefined
  if (venture) {
    return text(
      `# ${venture.name}`, "", `${venture.role}, ${venture.period}`, "", venture.description.join("\n\n"), "",
      ...venture.links.map((l) => `${l.label}: ${l.href}`),
    )
  }
  const pages: Record<string, () => string> = {
    "/about": () =>
      text(
        `# ${profile.name} (${profile.alternateName})`, "", profile.bio.join("\n\n"), "", "## Right now", bullets(profile.now), "",
        "## Off the clock", bullets(profile.offTheClock.map((o) => `${o.title}: ${o.body}`)), "",
        `## By the numbers, as of ${numbers.asOf}`,
        bullets([
          `${numbers.codingHours} hours of coding tracked by WakaTime, all time`,
          ...numbers.languageHours.map((l) => `${l.name}: ${l.hours} hours`),
          `${numbers.contributions} GitHub contributions in the past year`,
        ]),
      ),
    "/contact": () => text("# Contact", "", `Email: ${profile.email}`, ...profile.socials.map((s) => `${s.label}: ${s.href}${s.note ? `\n    ${s.note}` : ""}`)),
    "/hire": () => text(`# ${hire.status}`, "", hire.summary, "", bullets(hire.roles), "", "## Done so far", bullets(hire.strengths), "", hire.howToReach),
    "/resume": () =>
      text(
        `# ${profile.name}`, resume.headline, `${profile.location.display}  ${profile.email}`, "", resume.summary, "",
        "## Experience", ...resume.experience.map(entry), "## Projects", ...resume.projects.map(entry),
        "## Education", ...resume.education.map(entry), "## Certifications", bullets(resume.certifications),
      ),
    "/timeline": () => text("# Timeline", "", ...timeline.map((t) => `${t.period.padEnd(22)} ${t.title}: ${t.body}`)),
    "/skills": () => text("# Skills", "", ...skillGroups.map((g) => `${g.title}: ${g.skills.map((s) => s.name).join(", ")}`)),
    "/open-source": () => text("# Merged pull requests", "", ...contributions.flatMap((c) => c.pulls.map((p) => `${p.merged}  ${c.repo}  ${p.href}`))),
    "/friends": () => text("# Friends", "", ...friends.map((f) => `${f.name}${f.isGF ? " (my girlfriend)" : ""}${f.website ? `  ${f.website}` : f.github ? `  ${f.github}` : ""}`)),
    "/activity": () => text("Recent public activity is fetched by the Activity app.", "Run: open activity.log"),
    "/videos": () => text("#EXTM3U", `# YouTube ${youtube.handle}, since ${youtube.since}. List the uploads with: open videos.m3u`, youtube.href),
    "/system": () => text(`NAME="${OS_NAME}"`, `VERSION="${OS_VERSION}"`, "ID=rejectos", `PRETTY_NAME="${OS_NAME} ${OS_VERSION}"`, `HOME_URL="${profile.links.site}"`),
    "/security": () => text(...securityHeaders(false).map((h) => `${h.key}: ${h.value}`)),
  }
  const made = pages[href]
  if (made) return made()
  const game = href.startsWith("/games/") ? getGame(href.slice(7)) : undefined
  if (game) return text("#!/bin/rmsh", `# ${game.name}: ${game.summary}`, `open ${href}`)
  return text("#!/bin/rmsh", `# ${findRoute(href)?.description ?? ""}`, `open ${href}`)
}

const today = findRoute("/")!.updated

const file = (content: string, more: Partial<FsNode> = {}): FsNode => ({ text: content, owner: "root", mode: 0o644, mtime: today, ...more })
const dir = (children: Record<string, FsNode>, more: Partial<FsNode> = {}): FsNode => ({ children, owner: "root", mode: 0o755, mtime: today, ...more })

/** A registry entry as a read only file or folder; programs can be run. */
function fromVfs(node: VfsNode, runnable: boolean): FsNode {
  if (node.children) {
    const children = Object.fromEntries(node.children.map((c) => [c.name, fromVfs(c, runnable || c.name === "games" || c.name === "bin")]))
    return dir(children, { owner: "liam", mode: 0o555, href: node.href })
  }
  const mtime = findRoute(node.href)!.updated
  return file(page(node.href), { owner: runnable ? "root" : "liam", mode: runnable ? 0o555 : 0o444, href: node.href, mtime })
}

export function terminalFiles(): FsNode {
  const root = fromVfs(vfs, false)
  const at = (node: FsNode, name: string) => node.children![name]
  const etc = at(root, "etc")
  const home = at(root, "home")
  const liam = at(home, "liam")
  const bin = at(root, "bin")
  for (const node of [root, etc, home, bin]) Object.assign(node, { owner: "root", mode: 0o755 })
  Object.assign(liam, { owner: "liam", mode: 0o755 })

  // Every built in and every app can be listed in /bin.
  for (const name of Object.keys(commands)) bin.children![name] ??= file("rmsh built in\n", { mode: 0o755 })
  for (const a of apps) if (a.app !== "home") bin.children![a.app] ??= file(page(a.href), { mode: 0o755, href: a.href })

  Object.assign(etc.children!, {
    motd: file(
      text(
        `Welcome to ${OS_NAME} ${OS_VERSION} (rmsh)`, "",
        " * Who runs this machine:  cat about.md",
        " * Look around:            ls, tree projects",
        " * Every command:          help", "",
      ),
    ),
    hostname: file("rejectos\n"),
    passwd: file(text("root:x:0:0:root:/root:/usr/sbin/nologin", "liam:x:1000:1000:Liam Henry:/home/liam:/bin/rmsh", "guest:x:1001:1001::/home/guest:/usr/sbin/nologin")),
    shadow: file("root:*:0:0:99999:7:::\n", { mode: 0o640 }),
  })

  Object.assign(liam.children!, {
    "music.m3u": file(text("#EXTM3U", `# ${playlist.name}. Play it with: open music`, playlist.href), { owner: "liam", mode: 0o444, href: "/music" }),
    notes: dir(Object.fromEntries(Object.entries(WELCOME_NOTES).map(([name, body]) => [name, file(body, { owner: "liam" })])), { owner: "liam" }),
    ".bashrc": file(text("# rmsh reads nothing from here. It just looks right.", "export EDITOR=nano"), { owner: "liam", mode: 0o444 }),
    ".plan": file(text(...profile.now), { owner: "liam", mode: 0o444 }),
    ".arcade": file(
      text(
        "A wallpaper is hidden in this machine.", "",
        "On the desktop, not in here:  up up down down left right left right b a",
        "Or, if your thumbs are tired, type: arcade",
      ),
      { owner: "liam", mode: 0o400 },
    ),
    ".secret": file(
      text(
        "You found the hidden file.", "",
        "Things worth typing: sl, cowsay, cmatrix, fortune, isitpink pink,",
        "make coffee, sudo make me a sandwich, panic", "",
        "There is another one: cat ~/.arcade",
      ),
      { owner: "liam", mode: 0o400 },
    ),
  })

  Object.assign(home.children!, { guest: dir({}, { mode: 0o700 }) })
  Object.assign(root.children!, {
    root: dir({}, { mode: 0o700 }),
    tmp: dir({}, { mode: 0o1777 }),
    usr: dir({ games: dir({ ...at(liam, "games").children! }) }),
    var: dir({ log: dir({ "boot.log": file(text(...bootLog(OS_VERSION))) }) }),
  })
  return root
}
