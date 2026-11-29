// axe against the WCAG 2.1 A and AA rules. Any finding fails, whatever its impact.
import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"

export async function check(page: Page, what: string) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze()
  const found = violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(", ")}`)
  expect(found, what).toEqual([])
}
