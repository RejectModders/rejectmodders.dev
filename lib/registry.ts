// Every URL on the site, derived from content/. Pages read their metadata
// and window chrome from here; the sitemap, launcher, file system and
// terminal read the same list, so nothing is written twice.
import { contributions } from "@/content/contributions"
import friendsJson from "@/content/friends.json"
import { games } from "@/content/games"
import { hire } from "@/content/hire"
import { profile } from "@/content/profile"
import { projects } from "@/content/projects"
import { resume } from "@/content/resume"
import type { Friend, IsoDate } from "@/content/schema"
import { skillGroups } from "@/content/skills"
import { timeline } from "@/content/timeline"
import { ventures } from "@/content/ventures"
import type { IconName } from "@/os/icons"
import type { HomePage } from "@/os/shell/home-pages"

export const friends: Friend[] = friendsJson

export type AppId =
  | "home" | "about" | "timeline" | "projects" | "ventures" | "skills" | "open-source"
  | "activity" | "friends" | "contact" | "hire" | "resume" | "files" | "terminal"
  | "settings" | "system" | "security" | "games" | "music" | "browser" | "calculator" | "notes" | "paint"
  | "pictures" | "photos" | "writing" | "clock" | "tasks" | "trash" | "privacy" | "terms" | "not-found"

export interface RouteEntry {
  href: string
  app: AppId
  /** Short name for tabs, icons and the launcher. */
  name: string
  /** Window title, written as a path. */
  path: string
  /** Document title without the site suffix. */
  title: string
  description: string
  icon: IconName
  /** Listed in the sitemap and indexable. */
  index: boolean
  updated: IsoDate
  /** Parent URL for breadcrumbs. */
  parent?: string
  /** Preferred window size on the desktop, in pixels. */
  size?: [number, number]
  keywords?: string[]
}

export interface AppDef extends RouteEntry {
  /** Shown as a desktop icon. */
  desktop: boolean
  /** The home screen it is on, on a phone or tablet. The desktop ignores it. */
  homePage: HomePage
  /** Place in the phone and tablet dock. A phone shows the first four. */
  dock?: number
}

const latest = (dates: IsoDate[]): IsoDate => dates.reduce((a, b) => (a > b ? a : b))
const SITE_UPDATED: IsoDate = "2026-11-28"
/** When the Privacy and Terms pages, and the links to them, last changed. */
const LEGAL_UPDATED: IsoDate = "2026-11-29"

export const apps: AppDef[] = [
  {
    href: "/", app: "home", name: "Home", path: "~", icon: "home", desktop: false, homePage: "home", index: true, size: [780, 720],
    title: "Liam Henry (RejectModders), web developer and hosting founder",
    description: "Liam Henry, also known as RejectModders: hosting company founder and web developer from Missouri, behind WSLATL LLC and VulnRadar. Open the apps to see projects, resume and more.",
    updated: profile.updated,
  },
  {
    href: "/about", app: "about", name: "About", path: "~/about", icon: "user", desktop: true, homePage: "home", dock: 1, index: true,
    title: "About", description: "Who Liam Henry (RejectModders) is: a web developer and hosting company founder from Missouri, what he works on now and where to find him.",
    updated: profile.updated, keywords: ["bio", "liam", "me", "whoami", "wakatime", "hours", "contributions", "gaming", "music", "linux", "cop videos", "hobbies"],
  },
  {
    href: "/projects", app: "projects", name: "Projects", path: "~/projects", icon: "code", desktop: true, homePage: "home", dock: 2, index: true,
    title: "Projects", description: "VulnRadar and its tools, WSLATL hosting, Discord tooling, games and this site: every project with its status, languages and links.",
    updated: latest(projects.map((p) => p.updated)), keywords: ["work", "portfolio", "repos"],
  },
  {
    href: "/browser", app: "browser", name: "Browser", path: "~/browser", icon: "globe", desktop: true, homePage: "home", dock: 6, index: false, size: [1040, 720],
    title: "Browser", description: "The RejectOS web browser: the resume and projects as built in pages, and Wikipedia search inside the window.",
    updated: SITE_UPDATED, keywords: ["web", "internet", "search", "wikipedia"],
  },
  {
    href: "/ventures", app: "ventures", name: "Ventures", path: "~/ventures", icon: "building", desktop: true, homePage: "home", index: true,
    title: "Ventures", description: "The organisations behind Liam Henry's work: WSLATL LLC, VulnRadar and the former Disutils Team.",
    updated: latest(ventures.map((v) => v.updated)), keywords: ["companies", "founder", "business"],
  },
  {
    href: "/resume", app: "resume", name: "Resume", path: "~/resume", icon: "file", desktop: true, homePage: "home", dock: 5, index: true,
    title: "Resume", description: "Resume of Liam Henry (RejectModders): experience, skills, projects and education, ready to print.",
    updated: resume.updated, keywords: ["cv", "experience"],
  },
  {
    href: "/contact", app: "contact", name: "Contact", path: "~/contact", icon: "mail", desktop: true, homePage: "home", dock: 3, index: true,
    title: "Contact", description: "Reach Liam Henry (RejectModders) by email at liam@rejectmodders.dev, on GitHub or on Discord.",
    updated: profile.updated, keywords: ["email", "discord", "message"],
  },
  {
    href: "/hire", app: "hire", name: "Hire", path: "~/hire", icon: "briefcase", desktop: true, homePage: "home", index: true,
    title: "Hire", description: "Liam Henry is open to IT, web development, support and operations roles. What he does and how to reach him.",
    updated: hire.updated, keywords: ["job", "work", "available"],
  },
  {
    href: "/timeline", app: "timeline", name: "Timeline", path: "~/timeline", icon: "clock", desktop: false, homePage: "home", index: true,
    title: "Timeline", description: "From joining GitHub in August 2023 to WSLATL LLC and VulnRadar: how RejectModders got here.",
    updated: SITE_UPDATED, keywords: ["history", "journey"],
  },
  {
    href: "/skills", app: "skills", name: "Skills", path: "~/skills", icon: "target", desktop: false, homePage: "home", index: true,
    title: "Skills", description: "Servers, web development, databases, security and support skills Liam Henry uses, with the projects that show them.",
    updated: SITE_UPDATED, keywords: ["stack", "languages", "tech"],
  },
  {
    href: "/open-source", app: "open-source", name: "Open source", path: "~/open-source", icon: "git", desktop: false, homePage: "home", index: true,
    title: "Open source", description: "Pull requests Liam Henry has had merged into projects outside his own: is-a-dev, Lavalink lists, Pelican docs and JetBrains swot.",
    updated: latest(contributions.flatMap((c) => c.pulls.map((p) => p.merged))), keywords: ["contributions", "pull requests"],
  },
  {
    href: "/activity", app: "activity", name: "Activity", path: "~/activity", icon: "chart", desktop: false, homePage: "apps", index: true,
    title: "Activity", description: "Recent public GitHub activity from RejectModders, refreshed every hour.",
    updated: SITE_UPDATED, keywords: ["github", "commits", "recent"],
  },
  {
    href: "/friends", app: "friends", name: "Friends", path: "~/friends", icon: "users", desktop: true, homePage: "home", index: true,
    title: "Friends", description: "The people who matter to RejectModders. A community maintained list: friends add themselves by pull request.",
    updated: SITE_UPDATED, keywords: ["people"],
  },
  {
    href: "/games", app: "games", name: "Games", path: "~/games", icon: "gamepad", desktop: true, homePage: "apps", index: true,
    title: "Games", description: `${games.length} small games built into RejectOS, from Minesweeper, Snake and Pong to Sudoku, Math Sprint and Make 24.`,
    updated: latest(games.map((g) => g.updated)), keywords: ["play", "fun"],
  },
  {
    href: "/music", app: "music", name: "Music", path: "~/music", icon: "music", desktop: true, homePage: "apps", dock: 7, index: false, size: [480, 640],
    title: "Music", description: "Liam Henry's playlist Legends Never Die in a Spotify player that loads only when you open it.",
    updated: SITE_UPDATED, keywords: ["spotify", "playlist", "songs", "player"],
  },
  {
    href: "/files", app: "files", name: "Files", path: "/", icon: "folder", desktop: true, homePage: "apps", index: false,
    title: "Files", description: "Browse RejectOS as a file system. Every file opens the page it stands for.",
    updated: SITE_UPDATED, keywords: ["explorer", "browse", "ls"],
  },
  {
    href: "/terminal", app: "terminal", name: "Terminal", path: "~/terminal", icon: "terminal", desktop: true, homePage: "apps", dock: 4, index: false, size: [780, 500],
    title: "Terminal", description: "A shell over the RejectOS file system, with pipes, history, Tab completion, an editor, a window monitor and a few secrets.",
    updated: SITE_UPDATED, keywords: ["shell", "console", "cli", "command"],
  },
  {
    href: "/notes", app: "notes", name: "Notes", path: "~/notes", icon: "note", desktop: true, homePage: "apps", index: false, size: [760, 560],
    title: "Notes", description: "A note taking app. Notes are kept only in your browser and the terminal sees them as files in ~/notes.",
    updated: SITE_UPDATED, keywords: ["text", "editor", "write", "memo"],
  },
  {
    href: "/calculator", app: "calculator", name: "Calculator", path: "~/calculator", icon: "calculator", desktop: false, homePage: "apps", index: false, size: [380, 660],
    title: "Calculator", description: "A calculator with brackets, percentages, keyboard input and a history of your answers.",
    updated: SITE_UPDATED, keywords: ["sum", "maths", "math"],
  },
  {
    href: "/paint", app: "paint", name: "Paint", path: "~/paint", icon: "brush", desktop: true, homePage: "apps", index: false, size: [920, 700],
    title: "Paint", description: "A small drawing app with a pencil, shapes, a fill bucket and undo. It works with a mouse, a finger or the keyboard.",
    updated: SITE_UPDATED, keywords: ["draw", "art", "sketch", "canvas"],
  },
  {
    href: "/pictures", app: "pictures", name: "Pictures", path: "~/pictures", icon: "image", desktop: false, homePage: "apps", index: false, size: [780, 600],
    title: "Pictures", description: "The drawings you saved, in an image viewer that can set one as your wallpaper.",
    updated: SITE_UPDATED, keywords: ["images", "viewer", "wallpaper", "drawings"],
  },
  {
    href: "/photos", app: "photos", name: "Photos", path: "~/photos", icon: "camera", desktop: true, homePage: "apps", index: true, size: [960, 680],
    title: "Photos", description: "Photo albums from Liam Henry's life, in a viewer with a slideshow that can set any photo as your wallpaper.",
    updated: SITE_UPDATED, keywords: ["gallery", "albums", "pictures", "slideshow", "camera"],
  },
  {
    href: "/clock", app: "clock", name: "Clock", path: "~/clock", icon: "clock", desktop: false, homePage: "apps", index: false, size: [520, 700],
    title: "Clock and Calendar", description: "A clock with a few time zones, a month calendar, a stopwatch and a countdown timer.",
    updated: SITE_UPDATED, keywords: ["time", "calendar", "date", "timer", "stopwatch", "alarm"],
  },
  {
    href: "/tasks", app: "tasks", name: "Task Manager", path: "~/tasks", icon: "pulse", desktop: false, homePage: "system", index: false, size: [660, 540],
    title: "Task Manager", description: "The windows that are open right now, as processes you can switch to, minimise or end.",
    updated: SITE_UPDATED, keywords: ["processes", "monitor", "top", "system", "kill"],
  },
  {
    href: "/trash", app: "trash", name: "Trash", path: "~/trash", icon: "trash", desktop: true, homePage: "system", index: false, size: [700, 500],
    title: "Trash", description: "Deleted notes and pictures, waiting to be restored or emptied for good.",
    updated: SITE_UPDATED, keywords: ["bin", "deleted", "restore", "recycle"],
  },
  {
    href: "/security", app: "security", name: "Posture", path: "~/security", icon: "shield", desktop: false, homePage: "system", index: true,
    title: "Security posture", description: "How this site protects its visitors: every security header and the content security policy, explained line by line.",
    updated: SITE_UPDATED, keywords: ["headers", "csp", "security.txt", "disclosure"],
  },
  {
    href: "/system", app: "system", name: "About this computer", path: "/etc/os-release", icon: "computer", desktop: false, homePage: "system", index: true,
    title: "About this computer", description: "About RejectOS: its version, what this computer really is, the release notes and credits for the icons and fonts.",
    updated: LEGAL_UPDATED, keywords: ["version", "credits", "changelog", "os", "about rejectos", "system"],
  },
  {
    href: "/privacy", app: "privacy", name: "Privacy", path: "~/privacy", icon: "lock", desktop: false, homePage: "system", index: true,
    title: "Privacy", description: "What this site keeps in your browser, which other services it contacts, what the server logs and how to ask about it.",
    updated: LEGAL_UPDATED, keywords: ["data", "cookies", "storage", "logs", "policy", "legal"],
  },
  {
    href: "/terms", app: "terms", name: "Terms", path: "~/terms", icon: "document", desktop: false, homePage: "system", index: true,
    title: "Terms", description: "The terms for using this site: no warranty, files kept only in your browser, fair use and other services.",
    updated: LEGAL_UPDATED, keywords: ["conditions", "rules", "legal"],
  },
  {
    href: "/settings", app: "settings", name: "Settings", path: "~/settings", icon: "sliders", desktop: true, homePage: "system", index: false,
    title: "Settings", description: "Theme, motion, wallpaper and boot options for RejectOS, plus a reset for saved windows.",
    updated: SITE_UPDATED, keywords: ["preferences", "theme", "dark", "light"],
  },
]

/** Writing gets its icon only while a post is published, so it stays out of `apps` and the static lists built from it. */
export const writingApp: AppDef = {
  href: "/writing", app: "writing", name: "Writing", path: "~/writing", icon: "note", desktop: true, homePage: "home", index: true, size: [820, 720],
  title: "Writing", description: "Short posts by Liam Henry, written on RejectOS.",
  updated: SITE_UPDATED,
}

/** Desktop shortcuts to other sites: the partner card's website. */
export const desktopLinks = friends
  .filter((f) => f.isGF && f.website)
  .map((f) => ({ name: f.name, href: f.website!, icon: "heart" as IconName }))

const app = (id: AppId) => {
  const found = apps.find((a) => a.app === id)
  if (!found) throw new Error(`Unknown app ${id}`)
  return found
}

const projectRoutes: RouteEntry[] = projects.map((p) => ({
  href: `/projects/${p.slug}`, app: "projects", name: p.name, path: `~/projects/${p.slug}`, icon: "code",
  title: p.name, description: p.summary, index: true, updated: p.updated, parent: "/projects",
  keywords: p.languages,
}))

const ventureRoutes: RouteEntry[] = ventures.map((v) => ({
  href: `/ventures/${v.slug}`, app: "ventures", name: v.name, path: `~/ventures/${v.slug}`, icon: "building",
  title: `Ventures: ${v.name}`, description: `${v.name}: ${v.summary} ${v.role}, ${v.period}.`, index: true, updated: v.updated, parent: "/ventures",
}))

const gameRoutes: RouteEntry[] = games.map((g) => ({
  href: `/games/${g.slug}`, app: "games", name: g.name, path: `~/games/${g.slug}`, icon: g.icon, size: g.size,
  title: g.name, description: `${g.summary} Play ${g.name} in RejectOS with keyboard or touch.`, index: true,
  updated: g.updated, parent: "/games",
}))

const pageRoutes: RouteEntry[] = [...apps, ...projectRoutes, ...ventureRoutes, ...gameRoutes]

// The virtual file system. Folders get a URL under /files; files point at
// the page they stand for, so the tree never holds a second copy of content.
export interface VfsNode {
  name: string
  /** Absolute path in the tree, "/" for the root. */
  path: string
  href: string
  description: string
  children?: VfsNode[]
}

const file = (name: string, href: string): VfsNode => {
  const r = pageRoutes.find((x) => x.href === href)
  if (!r) throw new Error(`File ${name} points at missing page ${href}`)
  return { name, path: "", href, description: r.description }
}
const dir = (name: string, children: VfsNode[]): VfsNode => ({ name, path: "", href: "", description: "", children })

function place(node: VfsNode, parent: string): VfsNode {
  const path = parent === "" ? "/" : `${parent === "/" ? "" : parent}/${node.name}`
  if (!node.children) return { ...node, path }
  const href = path === "/" ? "/files" : `/files${path}`
  return { ...node, path, href, description: `Folder ${path}`, children: node.children.map((c) => place(c, path)) }
}

export const vfs: VfsNode = place(
  dir("", [
    dir("home", [
      dir("liam", [
        file("about.md", "/about"),
        file("contact.md", "/contact"),
        file("hire.md", "/hire"),
        file("resume.md", "/resume"),
        file("timeline.md", "/timeline"),
        file("skills.md", "/skills"),
        file("open-source.md", "/open-source"),
        file("friends.md", "/friends"),
        file("activity.log", "/activity"),
        dir("projects", projects.map((p) => file(`${p.slug}.md`, `/projects/${p.slug}`))),
        dir("ventures", ventures.map((v) => file(`${v.slug}.md`, `/ventures/${v.slug}`))),
        dir("games", games.map((g) => file(g.slug, `/games/${g.slug}`))),
      ]),
    ]),
    dir("etc", [file("os-release", "/system"), file("security", "/security")]),
    dir("bin", ["browser", "calculator", "clock", "music", "notes", "paint", "photos", "pictures", "settings", "tasks", "terminal", "trash"].map((name) => file(name, `/${name}`))),
    file("CREDITS", "/system"),
  ]),
  "",
)

export function walkVfs(node: VfsNode = vfs): VfsNode[] {
  return [node, ...(node.children ?? []).flatMap((c) => walkVfs(c))]
}

const folderRoutes: RouteEntry[] = walkVfs()
  .filter((n) => n.children && n.path !== "/")
  .map((n) => ({
    href: n.href, app: "files", name: n.name, path: n.path, icon: "folder", title: `Files: ${n.path}`,
    description: `The ${n.path} folder of RejectOS: ${n.children!.map((c) => c.name).join(", ")}.`,
    index: false, updated: SITE_UPDATED, parent: "/files",
  }))

export const routes: RouteEntry[] = [...pageRoutes, ...folderRoutes]

export function getRoute(href: string): RouteEntry {
  const found = routes.find((r) => r.href === href)
  if (!found) throw new Error(`No route for ${href}`)
  return found
}

export const findRoute = (href: string) => routes.find((r) => r.href === href)

export const getProject = (slug: string) => projects.find((p) => p.slug === slug)
export const getVenture = (slug: string) => ventures.find((v) => v.slug === slug)
export const getGame = (slug: string) => games.find((g) => g.slug === slug)

/** What the client needs for icons, tabs and the launcher. */
export interface LauncherEntry {
  href: string
  name: string
  path: string
  icon: IconName
  kind: string
  keywords: string
}

export const launcherIndex: LauncherEntry[] = pageRoutes.map((r) => ({
  href: r.href,
  name: r.name,
  path: r.path,
  icon: r.icon,
  kind: r.parent ? app(r.app).name : "App",
  keywords: [r.title, r.description, ...(r.keywords ?? [])].join(" ").toLowerCase(),
}))

// Build time checks. A broken record fails the build instead of shipping.
function validate() {
  const problems: string[] = []
  const unique = (label: string, values: string[]) => {
    const seen = new Set<string>()
    for (const v of values) {
      if (seen.has(v)) problems.push(`duplicate ${label}: ${v}`)
      seen.add(v)
    }
  }
  unique("route", routes.map((r) => r.href))
  unique("project slug", projects.map((p) => p.slug))
  unique("venture slug", ventures.map((v) => v.slug))
  unique("game slug", games.map((g) => g.slug))

  const internal = (where: string, href: string) => {
    if (href.startsWith("/")) {
      if (!findRoute(href)) problems.push(`${where} links to missing page ${href}`)
    } else if (!href.startsWith("https://") && !href.startsWith("mailto:")) {
      problems.push(`${where} has a non https link ${href}`)
    }
  }
  for (const p of projects) {
    if (p.venture && !getVenture(p.venture)) problems.push(`project ${p.slug} names unknown venture ${p.venture}`)
    for (const href of Object.values(p.links)) if (href) internal(`project ${p.slug}`, href)
  }
  for (const v of ventures) for (const l of v.links) internal(`venture ${v.slug}`, l.href)
  unique("timeline title", timeline.map((t) => t.title))
  for (const t of timeline) if (t.href) internal(`timeline ${t.period}`, t.href)
  for (const s of profile.socials) internal(`social ${s.label}`, s.href)
  for (const f of profile.focus) internal("profile focus", f.link.href)
  for (const g of skillGroups) for (const s of g.skills) for (const slug of s.evidence ?? []) {
    if (!getProject(slug)) problems.push(`skill ${s.name} cites unknown project ${slug}`)
  }
  problems.push(...friendProblems(friendsJson as Record<string, unknown>[]))
  if (problems.length) throw new Error(`Content problems:\n${problems.join("\n")}`)
}

/** The partner card and its desktop shortcut are the owner's; a contributor cannot claim them. Change both here on purpose. */
const PARTNER = { name: "Amanda", website: "https://littlerahbit.com" }

/** Checks for content/friends.json, the file anyone may send a pull request for. */
export function friendProblems(list: Record<string, unknown>[]): string[] {
  const problems: string[] = []
  for (const f of list) {
    const who = `friend ${String(f.name)}`
    for (const key of Object.keys(f)) {
      if (!["name", "isGF", "github", "twitter", "website", "youtube", "avatar"].includes(key)) {
        problems.push(`${who} has a field that must not be published: ${key}`)
      }
    }
    for (const key of ["github", "twitter", "website", "youtube"]) {
      const v = f[key]
      if (v !== null && v !== undefined && (typeof v !== "string" || !v.startsWith("https://") || !URL.canParse(v))) {
        problems.push(`${who} ${key} must be an https link or null`)
      }
    }
    if (typeof f.github === "string" && !/^https:\/\/github\.com\/[A-Za-z0-9-]+$/.test(f.github)) {
      problems.push(`${who} github must be https://github.com/<username>`)
    }
    if (f.isGF !== false && (f.isGF !== true || f.name !== PARTNER.name || f.website !== PARTNER.website)) {
      problems.push(`${who} cannot have the partner card`)
    }
    if (f.avatar !== null && f.avatar !== undefined && (typeof f.avatar !== "string" || !/^\/friends\/[a-z0-9-]+\.(png|jpg|gif|webp)$/.test(f.avatar))) {
      problems.push(`${who} avatar must be /friends/<name>.png, .jpg, .gif or .webp`)
    }
  }
  if (list.filter((f) => f.isGF === true).length > 1) problems.push("only one friend can have the partner card")
  return problems
}
validate()
