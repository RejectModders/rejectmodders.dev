// axe against the WCAG 2.1 A and AA rules. Any finding fails, whatever its impact.
import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"

/** include limits the check to the part of the page that selector matches. */
export async function check(page: Page, what: string, include?: string) {
  const builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
  const { violations } = await (include ? builder.include(include) : builder).analyze()
  const found = violations.map((v) => `${v.impact} ${v.id}: ${v.nodes.slice(0, 4).map((n) => n.target.join(" ")).join(", ")}`)
  expect(found, what).toEqual([])
}
