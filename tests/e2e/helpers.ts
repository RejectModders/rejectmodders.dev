import { test as base, expect, type Page } from "@playwright/test"

/** A page that has booted before (no boot screen) and fails on console errors. */
export const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = []
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
    page.on("pageerror", (e) => errors.push(e.message))
    await provide(errors)
    expect(errors, "console errors").toEqual([])
  },
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("rejectos:v1:booted", "1")
      } catch {
        // Private mode: the boot screen tests cover this path.
      }
    })
    await provide(page)
  },
})

export { expect }

export const win = (page: Page, href: string) => page.locator(`.win[data-win="${href}"]`)
export const focused = (page: Page) => page.locator(".win[data-focused]")
export const historyLength = (page: Page) => page.evaluate(() => history.length)

/** Waits until the shell has taken over from the server rendered window. */
export async function live(page: Page) {
  await page.waitForFunction(() => document.querySelectorAll(".win").length > 0 && document.querySelector(".status"))
  await page.waitForLoadState("networkidle")
}
