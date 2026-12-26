import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { expect, test } from "@playwright/test"
import { contributions } from "../../content/contributions"
import friendsJson from "../../content/friends.json"
import { hire } from "../../content/hire"
import { profile } from "../../content/profile"
import { projects } from "../../content/projects"
import { resume } from "../../content/resume"
import { skillGroups } from "../../content/skills"
import { timeline } from "../../content/timeline"
import { ventures } from "../../content/ventures"
import { apps, desktopLinks, findRoute, friendProblems, routes, walkVfs, writingApp } from "../../lib/registry"
import { HOME_PAGES } from "../../os/shell/home-pages"

const published = JSON.stringify({ profile, projects, apps, resume, skillGroups, timeline, ventures, hire, contributions, friendsJson })

// Importing the registry runs its build checks; these add the rules that
// matter most for what reaches the public site.

test("every route has a unique URL, title and description", () => {
  const unique = (xs: string[]) => new Set(xs).size === xs.length
  const pages = routes.filter((r) => r.app !== "files")
  expect(unique(routes.map((r) => r.href))).toBe(true)
  expect(unique(pages.map((r) => r.title))).toBe(true)
  expect(unique(pages.map((r) => r.description))).toBe(true)
})

test("every file in the file system opens a real page", () => {
  for (const node of walkVfs()) expect(findRoute(node.href), node.path).toBeTruthy()
})

test("friends never publish email or Discord", () => {
  for (const f of friendsJson as Record<string, unknown>[]) {
    expect(f).not.toHaveProperty("email")
    expect(f).not.toHaveProperty("discord")
  }
})

test("friends.json pull requests cannot add unsafe links or claim the partner card", () => {
  const ok = { name: "Someone", isGF: false, github: "https://github.com/some-one", twitter: null, website: "https://some.one", youtube: null, avatar: null }
  expect(friendProblems(friendsJson as Record<string, unknown>[])).toEqual([])
  expect(friendProblems([ok])).toEqual([])
  const bad: Record<string, unknown>[] = [
    { ...ok, website: "http://some.one" },
    { ...ok, website: "javascript:alert(1)" },
    { ...ok, youtube: "data:text/html,<script>alert(1)</script>" },
    { ...ok, twitter: "//evil.example" },
    { ...ok, github: "https://github.com.evil.example/x" },
    { ...ok, github: "https://github.com/x/y" },
    { ...ok, isGF: true },
    { ...ok, isGF: "yes" },
    { ...ok, name: "Amanda", isGF: true, website: "https://evil.example" },
    { ...ok, avatar: "/friends/../admin.png" },
    { ...ok, avatar: "/friends/me.svg" },
    { ...ok, avatar: "https://evil.example/me.png" },
  ]
  for (const f of bad) expect(friendProblems([f]), JSON.stringify(f)).not.toEqual([])
  // A second partner entry fails even when it copies the real one.
  const partner = (friendsJson as Record<string, unknown>[]).find((f) => f.isGF === true)!
  expect(friendProblems([partner, { ...partner }])).toContain("only one friend can have the partner card")
})

test("friend avatars are small images of the type their name says", () => {
  const magic: Record<string, (b: Buffer) => boolean> = {
    png: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
    gif: (b) => /^GIF8[79]a$/.test(b.toString("latin1", 0, 6)),
    webp: (b) => b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP",
  }
  for (const f of friendsJson as { avatar: string | null }[]) {
    if (!f.avatar) continue
    const name = f.avatar.slice("/friends/".length)
    const bytes = readFileSync(`public/friends/${name}`)
    expect(bytes.length, name).toBeLessThanOrEqual(200 * 1024)
    expect(magic[name.split(".").pop()!](bytes), `${name} is not the type its name says`).toBe(true)
  }
})

test("desktop apps are listed in home screen order, so grouping them by screen keeps the desktop order", () => {
  const screens = apps.filter((a) => a.desktop).map((a) => Object.keys(HOME_PAGES).indexOf(a.homePage))
  expect(screens).toEqual([...screens].sort((a, b) => a - b))
})

test("copy follows the writing rules", () => {
  expect(published).not.toMatch(/[\u2013\u2014\u00b7]/)
  expect(published).not.toMatch(/\d+\+? (vulnerability )?checks/i)
  expect(published).not.toMatch(/MaileTon|disutils\.com/)
})

test("no phone number, postcode, personal mailbox or PDF is published", () => {
  // Patterns on purpose, so the private values themselves are never written down.
  expect(published).not.toMatch(/\(\d{3}\)\s?\d{3}-\d{4}|\b\d{3}-\d{3}-\d{4}\b/)
  expect(published).not.toMatch(/@(gmail|outlook|hotmail|yahoo)\./i)
  expect(published).not.toMatch(/\b(MO|Missouri),? \d{5}\b/)
  const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  expect(files).not.toMatch(/\.pdf$/im)
})

test("the name, the partner's link and the project list are right", () => {
  expect(profile.name).toBe("Liam Henry")
  expect(profile.alternateName).toBe("RejectModders")
  expect(desktopLinks).toEqual([{ name: "Amanda", href: "https://littlerahbit.com", icon: "heart" }])
  expect(projects.map((p) => p.slug)).not.toContain("is-it-pink")
  expect(profile.socials.find((s) => s.label === "is-it.pink")?.note).toBeTruthy()
  // Only repositories that anyone can open.
  const owners = projects.flatMap((p) => (p.links.repo ? [new URL(p.links.repo).pathname.split("/")[1]] : []))
  expect([...new Set(owners)].sort()).toEqual(["RejectModders", "VulnRadar", "disutils", "wslatl"])
})

test("the style sheet holds every app's window size", () => {
  const css = readFileSync("app/globals.css", "utf8")
  const rules = [...css.matchAll(/^\.win\[data-(app|win)="([^"]+)"\] \{ --app-w: (\d+)px; --app-h: (\d+)px; \}/gm)]
  const inCss = Object.fromEntries(rules.map(([, , name, w, h]) => [name, [Number(w), Number(h)]]))
  // Games share one app name, so theirs go by address.
  const sized = [...routes, writingApp].flatMap((r) => (r.size ? [[r.app === "games" ? r.href : r.app, r.size]] : []))
  expect(inCss).toEqual(Object.fromEntries(sized))
})
