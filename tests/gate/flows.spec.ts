// The key flows, run in Chromium, Firefox and WebKit at phone, tablet and
// desktop widths.
import { expect, live, test, win } from "../e2e/helpers"
import type { Page } from "@playwright/test"

const noSidewaysScroll = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `sideways scroll on ${page.url()}`).toBe(true)

test.beforeEach(async ({ page }) => {
  // Nothing outside this site is needed to judge it.
  await page.route(/^https?:\/\/(?!localhost)/, (route) => route.fulfill({ status: 200, body: "" }))
})

test("an app opens from the home screen, a link goes deeper and Back returns", async ({ page, errors }) => {
  void errors
  await page.goto("/")
  await live(page)
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam Henry")
  await noSidewaysScroll(page)
  // The keyboard way in works with a mouse, a finger and no pointer at all.
  await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Projects", exact: true }).press("Enter")
  await expect(page).toHaveURL(/\/projects$/)
  await expect(win(page, "/projects")).toBeVisible()
  await noSidewaysScroll(page)
  await win(page, "/projects").getByRole("link", { name: "VulnRadar", exact: true }).first().click()
  await expect(page).toHaveURL(/\/projects\/vulnradar$/)
  await expect(page).toHaveTitle("VulnRadar | Liam Henry")
  await noSidewaysScroll(page)
  await page.goBack()
  await expect(page).toHaveURL(/\/projects$/)
})

test("the terminal runs a command", async ({ page, errors }) => {
  void errors
  await page.goto("/terminal")
  await live(page)
  const input = win(page, "/terminal").locator(".t-input textarea")
  await input.fill("pwd")
  await input.press("Enter")
  await expect(win(page, "/terminal").getByRole("log")).toContainText("/home/liam")
  await noSidewaysScroll(page)
})

test("a game takes a move", async ({ page, errors }) => {
  void errors
  await page.goto("/games/tic-tac-toe")
  await live(page)
  const squares = win(page, "/games/tic-tac-toe").getByRole("button", { name: /empty/i })
  await expect(squares).toHaveCount(9)
  await squares.first().click()
  await expect.poll(() => squares.count()).toBeLessThan(9)
  await noSidewaysScroll(page)
})

test("lock, sleep, shut down and restart can be left, with motion reduced", async ({ page, errors }) => {
  void errors
  await page.emulateMedia({ reducedMotion: "reduce" })
  await page.goto("/settings")
  await live(page)
  const settings = win(page, "/settings")
  await settings.getByRole("tab", { name: "Motion and power" }).click()
  const press = (name: string) => settings.getByRole("button", { name, exact: true }).click()

  await press("Lock")
  const lock = page.getByRole("dialog", { name: "Lock screen" })
  await lock.getByRole("button", { name: "Enter" }).click()
  await expect(lock).toHaveCount(0)

  await press("Sleep")
  const wake = page.getByRole("button", { name: "Wake RejectOS" })
  // The screensaver rests in the middle when motion is reduced.
  const mark = (await page.locator(".saver-bounce").boundingBox())!
  const view = page.viewportSize()!
  expect(Math.abs(mark.x + mark.width / 2 - view.width / 2)).toBeLessThan(4)
  await wake.click()
  await lock.getByRole("button", { name: "Enter" }).click()

  await press("Shut down")
  await page.getByRole("button", { name: "Power on" }).click()
  await page.getByRole("dialog", { name: "Restarting RejectOS" }).getByRole("button", { name: "Continue" }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator("dialog[open]")).toHaveCount(0)
})

test("a missing page is a real 404 inside the shell", async ({ page }) => {
  const response = await page.goto("/no-such-file")
  expect(response!.status()).toBe(404)
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No such file")
  await noSidewaysScroll(page)
})
