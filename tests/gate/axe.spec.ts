// axe on every app and the full screen states, in both themes, against the
// WCAG 2.1 A and AA rules. Any finding fails, whatever its impact.
import { apps, routes } from "../../lib/registry"
import { check } from "../e2e/axe"
import { expect, live, test, win } from "../e2e/helpers"

// Every app, every game, one of each other kind of page and a missing one.
const sitePages = [
  ...apps.map((a) => a.href),
  ...routes.filter((r) => r.parent === "/games").map((r) => r.href),
  "/projects/vulnradar", "/ventures/wslatl", "/files/home/liam", "/no-such-file",
]

for (const theme of ["light", "dark"] as const) {
  test.describe(`${theme} theme`, () => {
    test.use({ colorScheme: theme })

    test.beforeEach(async ({ page }) => {
      // Reading a whole page takes a while on a busy machine.
      test.slow()
      await page.emulateMedia({ reducedMotion: "reduce" })
      await page.route(/^https?:\/\/(?!localhost)/, (route) => route.fulfill({ status: 200, body: "" }))
    })

    for (const path of sitePages) {
      test(`axe ${path}`, async ({ page }) => {
        await page.goto(path)
        await live(page)
        await check(page, path)
      })
    }

    test("axe lock, sleep, shut down, restart and panic", async ({ page }) => {
      await page.goto("/settings")
      await live(page)
      const settings = win(page, "/settings")
      await settings.getByRole("tab", { name: "Motion and power" }).click()
      const press = (name: string) => settings.getByRole("button", { name, exact: true }).click()
      await press("Lock")
      await check(page, "lock screen")
      await page.getByRole("button", { name: "Enter" }).click()
      await press("Sleep")
      await check(page, "screensaver")
      await page.getByRole("button", { name: "Wake RejectOS" }).click()
      await page.getByRole("button", { name: "Enter" }).click()
      await press("Shut down")
      await check(page, "powered off")
      await page.getByRole("button", { name: "Power on" }).click()
      await check(page, "restart log")
      await page.getByRole("button", { name: "Continue" }).click()
      await page.goto("/terminal")
      await live(page)
      const input = win(page, "/terminal").locator(".t-input textarea")
      await input.fill("panic")
      await input.press("Enter")
      await expect(page.getByRole("dialog", { name: "A pretend kernel panic" })).toBeVisible()
      await check(page, "pretend panic")
    })
  })
}
