import { profile } from "../../content/profile"
import { youtube } from "../../content/youtube"
import { expect, live, test, win } from "./helpers"

test("About says what happens off the clock, with dated numbers, and search finds it", async ({ page, errors }) => {
  void errors
  await page.goto("/about")
  await live(page)
  const about = win(page, "/about")
  const off = about.getByRole("region", { name: "Off the clock" })
  for (const o of profile.offTheClock) await expect(off).toContainText(o.body)
  const numbers = about.getByRole("region", { name: "By the numbers" })
  await expect(numbers).toContainText("As of November 2026")
  await expect(numbers).toContainText("1,280+ hours")
  await expect(numbers).toContainText("about 7,400 contributions")
  await expect(numbers.getByRole("row")).toHaveCount(5)

  await page.keyboard.press("Control+k")
  await page.getByRole("combobox").fill("cop videos")
  await expect(page.getByRole("option").first()).toContainText("About")
})

// The list comes from YouTube while the test runs, so either state passes.
test("Videos lists uploads as plain links, or says it cannot, with nothing embedded", async ({ page, request, errors }) => {
  void errors
  await page.goto("/videos")
  await live(page)
  const videos = win(page, "/videos")
  await expect(videos.getByRole("link", { name: /Open the channel/ })).toHaveAttribute("href", youtube.href)
  await expect(videos.locator("table a, .panel").first()).toBeVisible()
  for (const a of await videos.locator("table a").all()) await expect(a).toHaveAttribute("href", /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/)
  await expect(videos.locator("iframe, img")).toHaveCount(0)
  expect(await (await request.get("/sitemap.xml")).text()).toContain("/videos</loc>")
})

test("however many windows are open, the front one's taskbar button is in view", async ({ page, errors }) => {
  void errors
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto("/")
  await live(page)
  for (const name of ["About", "Projects", "Ventures", "Resume", "Contact", "Friends", "Notes", "Paint"]) {
    // Headless WebKit now and then stops drawing and a page never arrives, so the choice is made again.
    await expect(async () => {
      await page.keyboard.press("Control+k")
      await page.getByRole("combobox").fill(name)
      await page.keyboard.press("Enter")
      await expect(page.locator(".st-tab[aria-current]")).toContainText(name, { timeout: 4000 })
    }).toPass()
  }
  const row = page.locator(".st-tabs")
  await expect(page.locator(".st-tab[aria-current]")).toBeInViewport({ ratio: 0.9 })
  // And a plain wheel brings the earlier ones back.
  await row.hover()
  await page.mouse.wheel(0, -5000)
  await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBe(0)
  // Brought back minimised, the buttons out of sight stay inside their row instead of widening the desktop.
  await page.waitForTimeout(600) // the layout is saved a moment after a change
  await page.reload()
  await live(page)
  await expect(page.locator(".st-tab[data-min]")).not.toHaveCount(0)
  expect(await page.locator(".os").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

test("a long page scrolls inside its window and never moves the desktop", async ({ page, errors }) => {
  void errors
  for (const path of ["/about", "/contact", "/projects", "/resume", "/timeline"]) {
    await page.goto(path)
    await live(page)
    expect(await page.locator(".os").evaluate((el) => el.scrollHeight - el.clientHeight), path).toBeLessThanOrEqual(0)
  }
  await page.goto("/about")
  await live(page)
  await win(page, "/about").getByRole("region", { name: "By the numbers" }).evaluate((el) => el.scrollIntoView({ block: "start" }))
  const bar = (await page.locator(".status").boundingBox())!
  expect(bar.y + bar.height).toBe(page.viewportSize()!.height)
})

test("the calculator takes the last of two operators", async ({ page, errors }) => {
  void errors
  await page.goto("/calculator")
  await live(page)
  const calc = win(page, "/calculator")
  await calc.locator(".calc-screen").focus()
  for (const key of ["5", "*", "-", "+", "2", "Enter"]) await page.keyboard.press(key)
  await expect(calc.locator(".calc-sum")).toHaveText("7")
})

test("counts of one are singular, and a new drawing gets a name of its own", async ({ page, errors }) => {
  void errors
  await page.goto("/files")
  await live(page)
  await expect(win(page, "/files").getByRole("row", { name: /home/ })).toContainText("1 item")
  await expect(win(page, "/files")).not.toContainText("1 items")

  await page.goto("/paint")
  await live(page)
  const save = win(page, "/paint").getByRole("button", { name: "Save", exact: true })
  const status = win(page, "/paint").getByRole("status")
  await save.click()
  await save.click()
  await expect(status).toContainText("drawing-2.png")
  await page.goto("/pictures")
  await live(page)
  const pictures = win(page, "/pictures")
  await pictures.getByRole("button", { name: "drawing-1.png" }).click()
  await pictures.getByRole("button", { name: "Move to Trash" }).click()
  await expect(pictures.getByRole("status")).toContainText("1 drawing,")
  await page.goto("/paint")
  await live(page)
  await save.click()
  // drawing-1 is in the Trash and drawing-2 is in Pictures.
  await expect(status).toContainText("drawing-3.png")
})

test("contact offers Discord without the expired invite", async ({ page, errors }) => {
  void errors
  await page.goto("/contact")
  await live(page)
  const contact = win(page, "/contact")
  await expect(contact.getByRole("link", { name: /Open Discord/ })).toHaveAttribute("href", profile.links.discord)
  await expect(contact.locator('a[href*="28RuT8WsKT"]')).toHaveCount(0)
})

test("a 404 outside the desktop still leads home", async ({ page }) => {
  await page.goto("/_not-found")
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("No such file")
  await expect(page.getByRole("link", { name: "Back to RejectOS" })).toHaveAttribute("href", "/")
})
