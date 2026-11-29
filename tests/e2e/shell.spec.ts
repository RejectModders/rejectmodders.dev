import { base, expect, focused, live, test, win } from "./helpers"

test.describe("window manager", () => {
  test("Ctrl+K opens the launcher and Enter opens the match", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await page.keyboard.press("Control+k")
    const search = page.getByRole("combobox", { name: "Search apps and pages" })
    await expect(search).toBeFocused()
    await search.fill("vuln cli")
    await page.keyboard.press("Enter")
    await expect(page).toHaveURL(/\/projects\/vulnradar-cli$/)
    await expect(page.getByRole("heading", { level: 1, name: "VulnRadar CLI" })).toBeFocused()
  })

  test("every window action works from the keyboard", async ({ page, errors }) => {
    void errors
    await page.goto("/about")
    await live(page)
    const about = win(page, "/about")
    await page.keyboard.press("Alt+Shift+ArrowLeft")
    await expect(about).toHaveAttribute("data-mode", "left")
    await page.keyboard.press("Alt+Shift+ArrowRight")
    await expect(about).toHaveAttribute("data-mode", "right")
    await page.keyboard.press("Alt+Shift+ArrowUp")
    await expect(about).toHaveAttribute("data-mode", "max")
    await page.keyboard.press("Alt+Shift+ArrowUp")
    await expect(about).toHaveAttribute("data-mode", "normal")

    // Move with the window menu: no dragging needed.
    await page.getByRole("button", { name: "Window menu for About" }).click()
    await page.getByRole("menuitem", { name: /Move/ }).click()
    const x0 = (await about.boundingBox())!.x
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("ArrowRight")
    await page.keyboard.press("Enter")
    expect((await about.boundingBox())!.x).toBe(x0 + 32)

    await page.keyboard.press("Alt+Shift+ArrowDown")
    await expect(about).toBeHidden()
    await expect(page.locator("[aria-live=polite]")).toHaveText("Minimised About")
  })

  test("dragging the title bar moves the window and the edge snaps it", async ({ page, errors }) => {
    void errors
    await page.goto("/about")
    await live(page)
    const about = win(page, "/about")
    const bar = about.locator(".win-bar")
    const box = (await bar.boundingBox())!
    await page.mouse.move(box.x + 200, box.y + 15)
    await page.mouse.down()
    await page.mouse.move(box.x + 100, box.y + 115, { steps: 6 })
    await page.mouse.up()
    const moved = (await about.boundingBox())!
    expect(Math.abs(moved.y - (box.y + 100))).toBeLessThanOrEqual(3)

    const bar2 = (await bar.boundingBox())!
    await page.mouse.move(bar2.x + 200, bar2.y + 15)
    await page.mouse.down()
    await page.mouse.move(1, 300, { steps: 8 })
    await page.mouse.up()
    await expect(about).toHaveAttribute("data-mode", "left")
  })

  test("the window menu and status line are labelled for screen readers", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await page.getByRole("button", { name: "Window menu for Home" }).click()
    const menu = page.getByRole("menu", { name: "Home window" })
    await expect(menu).toBeVisible()
    await expect(menu.getByRole("menuitem").first()).toBeFocused()
    await page.keyboard.press("Escape")
    await expect(menu).toBeHidden()
    await expect(page.getByRole("button", { name: "Window menu for Home" })).toBeFocused()
    await expect(focused(page)).toHaveAttribute("data-win", "/")
  })

  test("theme follows the stored choice before the first paint", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("rejectos:v1:theme", "light"))
    await page.emulateMedia({ colorScheme: "dark" })
    await page.goto("/about", { waitUntil: "commit" })
    await page.waitForSelector("html[data-theme]", { state: "attached" })
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe("light")
  })
})

base.describe("boot screen", () => {
  base("plays once per browser session on /, and any key ends it", async ({ page }) => {
    await page.goto("/")
    const boot = page.locator(".boot")
    await expect(boot).toBeVisible()
    await page.keyboard.press("Space")
    await expect(boot).toBeHidden()
    await page.reload()
    await expect(boot).toBeHidden()
    // A new tab is a new session.
    const again = await page.context().newPage()
    // The boot screen is short, so look as soon as the page arrives.
    await again.goto("/", { waitUntil: "commit" })
    await expect(again.locator(".boot")).toBeVisible()
  })

  base("a click skips it without opening what is underneath", async ({ page }) => {
    await page.goto("/")
    await expect(page.locator(".boot")).toBeVisible()
    await page.mouse.click(56, 56)
    await expect(page.locator(".boot")).toBeHidden()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator(".icons [data-selected]")).toHaveCount(0)
  })

  base("follows the Settings choice", async ({ page }) => {
    await page.goto("/settings")
    await page.getByRole("tab", { name: "Motion and power" }).click()
    await page.getByLabel("Every visit").check()
    await page.goto("/")
    await expect(page.locator(".boot")).toBeVisible()
    await page.reload()
    await expect(page.locator(".boot")).toBeVisible()
    await page.goto("/settings")
    await page.getByRole("tab", { name: "Motion and power" }).click()
    await page.getByLabel("Off", { exact: true }).check()
    await page.evaluate(() => sessionStorage.clear())
    await page.goto("/")
    await expect(page.locator(".boot")).toBeHidden()
  })

  base("never on a deep link or on in app navigation", async ({ page }) => {
    await page.goto("/projects")
    await expect(page.locator(".boot")).toBeHidden()
    await expect(page.locator(".os[data-live]")).toBeAttached()
    await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "About" }).dblclick()
    await expect(page).toHaveURL(/\/about$/)
    await expect(page.locator(".boot")).toBeHidden()
  })

  base("holds still with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/")
    await expect(page.locator(".boot-lines li").first()).toBeVisible()
    expect(await page.locator(".boot-lines li").last().evaluate((el) => [getComputedStyle(el).opacity, getComputedStyle(el).animationName])).toEqual(["1", "none"])
    await expect(page.locator(".boot")).toBeHidden()
  })

  base("the content is underneath the whole time", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Liam Henry/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveCSS("opacity", "1")
  })
})
