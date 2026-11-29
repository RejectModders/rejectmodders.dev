import { execFileSync } from "node:child_process"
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
import { apps, desktopLinks, findRoute, routes, walkVfs } from "../../lib/registry"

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
