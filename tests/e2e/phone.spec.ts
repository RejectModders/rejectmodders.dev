import { expect, live, test, win } from "./helpers"

test.describe("phone shell", () => {
  test("home screen shows the identity widget, the app grid and the dock without sideways scroll", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam Henry")
    await expect(page.locator(".widget-id")).toContainText("RejectModders, Missouri")
    await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
    await expect(page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Skills" })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test("an app opens full screen and Home closes it", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "About" }).click()
    await expect(page).toHaveURL(/\/about$/)
    const about = win(page, "/about")
    await expect(about).toBeVisible()
    const box = (await about.boundingBox())!
    expect(box.width).toBe(390)

    await about.getByRole("button", { name: "Home" }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(win(page, "/about")).toHaveCount(0)
    await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
  })

  test("system Back closes the app too", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Projects" }).click()
    await expect(win(page, "/projects")).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(win(page, "/projects")).toHaveCount(0)
  })

  test("a deep link opens the app, and Home goes to the home screen", async ({ page, errors }) => {
    void errors
    await page.goto("/contact")
    await live(page)
    await expect(win(page, "/contact")).toBeVisible()
    await win(page, "/contact").getByRole("button", { name: "Home" }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam")
  })

  test("the terminal has a key row for Tab, arrows and Ctrl", async ({ page, errors }) => {
    void errors
    await page.goto("/terminal")
    await live(page)
    const frame = win(page, "/terminal")
    const input = frame.locator(".t-input textarea")
    const keys = frame.getByRole("toolbar", { name: "Terminal keys" })
    await input.fill("cat ab")
    await keys.getByRole("button", { name: "Tab" }).tap()
    await expect(input).toHaveValue("cat about.md ")
    await input.press("Enter")
    await keys.getByRole("button", { name: "Up" }).tap()
    await expect(input).toHaveValue("cat about.md ")
    await keys.getByRole("button", { name: "Ctrl" }).tap()
    await input.pressSequentially("c")
    await expect(frame.getByRole("log")).toContainText("cat about.md ^C")
  })

  test("music keeps playing after Home", async ({ page, errors }) => {
    void errors
    await page.route("https://open.spotify.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><p>player</p>" }))
    await page.goto("/")
    await live(page)
    await page.getByRole("button", { name: "Screen 2, Apps and games" }).tap()
    // A tap on the icon while the screens still slide stops them halfway.
    await expect.poll(() => page.locator(".pager").evaluate((el) => el.scrollLeft / el.clientWidth)).toBe(1)
    await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Music", exact: true }).tap()
    const frame = page.locator("iframe.player-frame")
    await expect(frame).toBeVisible()
    await frame.evaluate((el) => (el.dataset.same = "yes"))
    await win(page, "/music").getByRole("button", { name: "Home" }).tap()
    await expect(page).toHaveURL(/\/$/)
    await expect(frame).toBeHidden()
    await expect(frame).toHaveAttribute("data-same", "yes")
  })

  test("nothing scrolls sideways at 320 px", async ({ page, errors }) => {
    void errors
    await page.setViewportSize({ width: 320, height: 568 })
    for (const path of ["/", "/projects/vulnradar", "/skills", "/security", "/resume", "/music", "/terminal", "/browser", "/friends", "/contact"]) {
      await page.goto(path)
      await live(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true)
    }
  })
})
