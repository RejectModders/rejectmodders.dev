import { test as playwright, expect, type BrowserContext } from "@playwright/test"
import type { Page } from "@playwright/test"

/**
 * WebKit obeys upgrade-insecure-requests even on http://localhost and then asks
 * for every script over https. The live site is https, so for these local runs
 * only that one directive is taken out of the page's policy.
 */
async function allowPlainHttp(context: BrowserContext) {
  await context.route(/^http:\/\/localhost/, async (route) => {
    if (route.request().resourceType() !== "document") return route.fallback()
    const response = await route.fetch()
    const headers = response.headers()
    headers["content-security-policy"] = (headers["content-security-policy"] ?? "").replace("upgrade-insecure-requests; ", "")
    await route.fulfill({ response, headers })
  })
}

/** Playwright's test with a fresh visitor: nothing stored, so the boot screen plays. */
export const base = playwright.extend({
  context: async ({ context, browserName }, provide) => {
    if (browserName === "webkit") await allowPlainHttp(context)
    await provide(context)
  },
})

/** A page that has booted before (no boot screen) and fails on console errors. */
export const test = base.extend<{ errors: string[] }>({
  errors: async ({ page }, provide) => {
    const errors: string[] = []
    // WebKit and Firefox report work cut short by leaving the page as an error.
    const abandoned = /_rsc=\S+ due to access control checks|InvalidStateError: Navigated away from page/
    page.on("console", (m) => m.type() === "error" && !abandoned.test(m.text()) && errors.push(m.text()))
    page.on("pageerror", (e) => abandoned.test(e.message) || errors.push(e.message))
    await provide(errors)
    expect(errors, "console errors").toEqual([])
  },
  page: async ({ page }, provide) => {
    await page.addInitScript(() => {
      try {
        sessionStorage.setItem("rejectos:v1:booted", "1")
        // And has been welcomed, so no passing notice sits over the page.
        localStorage.setItem("rejectos:v1:welcomed", "true")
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

/** Waits until the shell has hydrated and taken over from the server rendered window. */
export async function live(page: Page) {
  await expect(page.locator(".os[data-live] .win").first()).toBeAttached()
  await page.waitForLoadState("networkidle")
}

/** Opens a desktop icon the way a mouse user does. */
export const openIcon = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name, exact: true }).dblclick()
