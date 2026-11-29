import { expect, live, test, win } from "./helpers"

test.describe("phone shell", () => {
  test("home screen shows the card, the app grid and the dock without sideways scroll", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam")
    await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
    await expect(page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Skills" })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })

  test("an app opens full screen and Back closes it", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "About" }).click()
    await expect(page).toHaveURL(/\/about$/)
    const about = win(page, "/about")
    await expect(about).toBeVisible()
    const box = (await about.boundingBox())!
    expect(box.width).toBe(390)

    await about.getByRole("button", { name: "Back" }).click()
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

  test("a deep link opens the app, and Back goes to the home screen", async ({ page, errors }) => {
    void errors
    await page.goto("/contact")
    await live(page)
    await expect(win(page, "/contact")).toBeVisible()
    await win(page, "/contact").getByRole("button", { name: "Back" }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam")
  })

  test("nothing scrolls sideways at 320 px", async ({ page, errors }) => {
    void errors
    await page.setViewportSize({ width: 320, height: 568 })
    for (const path of ["/", "/projects/vulnradar", "/skills", "/security"]) {
      await page.goto(path)
      await live(page)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true)
    }
  })
})
