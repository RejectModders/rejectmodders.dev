import { expect, test } from "@playwright/test"
import friendsJson from "../../content/friends.json"
import { profile } from "../../content/profile"
import { projects } from "../../content/projects"
import { apps, findRoute, routes, walkVfs } from "../../lib/registry"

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

test("copy follows the owner's rules", () => {
  const text = JSON.stringify({ profile, projects, apps })
  expect(text).not.toMatch(/[\u2013\u2014\u00b7]/)
  expect(text).not.toMatch(/\d+\+? (vulnerability )?checks/i)
  expect(text).not.toMatch(/MaileTon|disutils\.com/)
})
