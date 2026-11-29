import type { Page } from "@playwright/test"
import { expect, focused, live, test, win } from "./helpers"

const icon = (page: Page, name: string) =>
  page.locator(".icons li[data-desk]").filter({ has: page.getByRole("link", { name, exact: true }) })
const picked = (page: Page) => page.locator("[data-item][data-selected]")
const middle = async (page: Page, name: string) => {
  const b = (await icon(page, name).boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}
/** Empty desktop: halfway between the last column of icons and the open window. */
async function emptyX(page: Page) {
  const right = Math.max(...(await page.locator(".icons li[data-desk]").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right))))
  const left = (await page.locator(".win").first().boundingBox())!.x
  return Math.round((right + left) / 2)
}
/** Drags from a point to a point, leaving the button down when `hold` is set. */
async function drag(page: Page, from: [number, number], to: [number, number], hold = false) {
  await page.mouse.move(...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps: 8 })
  if (!hold) await page.mouse.up()
}

test.describe("desktop icons", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/")
    await live(page)
  })

  test("a click selects, a click on empty desktop clears, a double click opens", async ({ page, errors }) => {
    void errors
    await icon(page, "About").getByRole("link").click()
    await expect(picked(page)).toHaveCount(1)
    await icon(page, "Projects").getByRole("link").click()
    await expect(picked(page)).toHaveCount(1)
    await icon(page, "About").getByRole("link").click({ modifiers: ["Control"] })
    await expect(picked(page)).toHaveCount(2)
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator(".win")).toHaveCount(1)

    await page.mouse.click(260, 500)
    await expect(picked(page)).toHaveCount(0)

    await icon(page, "About").getByRole("link").dblclick()
    await expect(page).toHaveURL(/\/about$/)
    await expect(focused(page)).toHaveAttribute("data-win", "/about")
  })

  test("dragging draws a rectangle that selects, Ctrl adds and Escape cancels", async ({ page, errors }) => {
    void errors
    const about = await middle(page, "About")
    const projects = await middle(page, "Projects")
    const x = await emptyX(page)
    await drag(page, [x, projects.y + 10], [about.x, about.y], true)
    await expect(page.locator(".lasso")).toBeVisible()
    await expect(icon(page, "About")).toHaveAttribute("data-selected", "")
    await expect(icon(page, "Projects")).toHaveAttribute("data-selected", "")
    await expect(icon(page, "Ventures")).not.toHaveAttribute("data-selected")
    await page.mouse.up()
    await expect(page.locator(".lasso")).toHaveCount(0)
    const first = await picked(page).count()

    const contact = await middle(page, "Contact")
    await page.keyboard.down("Control")
    await drag(page, [x, contact.y + 4], [contact.x, contact.y])
    await page.keyboard.up("Control")
    await expect(icon(page, "About")).toHaveAttribute("data-selected", "")
    await expect(icon(page, "Contact")).toHaveAttribute("data-selected", "")
    const second = await picked(page).count()
    expect(second).toBeGreaterThan(first)

    await drag(page, [x, 840], [20, 20], true)
    await expect(page.locator(".lasso")).toBeVisible()
    await page.keyboard.press("Escape")
    await page.mouse.up()
    await expect(picked(page)).toHaveCount(second)
    await expect(page.locator(".lasso")).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
  })

  test("Enter opens every selected icon", async ({ page, errors }) => {
    void errors
    await icon(page, "About").getByRole("link").click()
    await icon(page, "Contact").getByRole("link").click({ modifiers: ["Control"] })
    await page.keyboard.press("Enter")
    await expect(win(page, "/about")).toBeAttached()
    await expect(win(page, "/contact")).toBeVisible()
    await expect(page).toHaveURL(/\/contact$/)
  })

  test("selected icons drag together, move with Ctrl and arrows, and stay put", async ({ page, errors }) => {
    void errors
    const at = async (name: string) => (await icon(page, name).boundingBox())!
    await icon(page, "About").getByRole("link").click()
    await icon(page, "Projects").getByRole("link").click({ modifiers: ["Control"] })
    const about = await at("About")
    const projects = await at("Projects")
    await drag(page, [about.x + 40, about.y + 30], [about.x + 240, about.y + 130])
    expect((await at("About")).x).toBe(about.x + 200)
    expect((await at("Projects")).y).toBe(projects.y + 100)
    await expect(page).toHaveURL(/\/$/)

    await icon(page, "About").getByRole("link").focus()
    await page.keyboard.press("Control+ArrowRight")
    expect((await at("About")).x).toBe(about.x + 216)

    await page.reload()
    await live(page)
    expect((await at("About")).x).toBe(about.x + 216)
    await page.mouse.click(1300, 500, { button: "right" })
    await page.getByRole("menuitem", { name: "Reset icon positions" }).click()
    expect((await at("About")).x).toBe(about.x)
  })

  test("the partner shortcut is a real link to her site", async ({ page, errors }) => {
    void errors
    const link = page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: /Amanda/ })
    await expect(link).toHaveAttribute("href", "https://littlerahbit.com")
    await expect(link).toHaveAttribute("target", "_blank")
  })
})

test.describe("files", () => {
  test("rows select by click or rectangle and open by double click or Enter", async ({ page, errors }) => {
    void errors
    await page.goto("/files/home/liam")
    await live(page)
    const files = win(page, "/files/home/liam")
    const row = (name: string) => files.locator("tr[data-item]").filter({ hasText: name })

    await row("about.md").getByRole("link").click()
    await expect(row("about.md")).toHaveAttribute("data-selected", "")
    await expect(page).toHaveURL(/\/files\/home\/liam$/)

    const a = (await row("about.md").boundingBox())!
    const c = (await row("hire.md").boundingBox())!
    await drag(page, [c.x + c.width - 12, c.y + c.height / 2], [a.x + a.width - 60, a.y + a.height / 2])
    await expect(files.locator("tr[data-selected]")).toHaveCount(3)

    await page.keyboard.press("Escape")
    await expect(files.locator("tr[data-selected]")).toHaveCount(0)

    await row("contact.md").getByRole("link").dblclick()
    await expect(page).toHaveURL(/\/contact$/)
  })
})
