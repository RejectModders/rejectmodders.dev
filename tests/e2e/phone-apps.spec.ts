import { expect, live, test, win } from "./helpers"

test("every app fits a small phone without sideways scroll", async ({ page, errors }) => {
  void errors
  test.setTimeout(120_000)
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of ["/calculator", "/notes", "/paint", "/pictures", "/clock", "/tasks", "/trash", "/settings", "/system", "/files"]) {
    await page.goto(path)
    await live(page)
    const frame = win(page, path)
    await expect(frame).toBeVisible()
    await expect(frame.locator(".app-loading, .app-stage > p.empty")).toHaveCount(0)
    // The task table scrolls inside its own box; nothing else may push sideways.
    const fits = await frame.locator(".win-body").evaluate((body) => body.scrollWidth <= body.clientWidth)
    expect(fits, path).toBe(true)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), path).toBe(true)
  }
})

test("the task table fits a phone without cutting a column off", async ({ page, errors }) => {
  void errors
  await page.goto("/tasks")
  await live(page)
  const table = win(page, "/tasks").locator(".table-wrap")
  await expect(table.getByRole("rowheader").first()).toBeVisible()
  expect(await table.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

test("touch: a sum, a settings page and a finger drawing", async ({ page, errors }) => {
  void errors
  await page.goto("/calculator")
  await live(page)
  for (const name of ["7", "Multiply", "6", "Equals"]) await page.getByRole("button", { name, exact: true }).tap()
  await expect(page.locator(".calc-sum")).toHaveText("42")

  await page.goto("/settings")
  await live(page)
  await page.getByRole("tab", { name: "Sound and notifications" }).tap()
  await expect(page.getByRole("slider", { name: "RejectOS volume" })).toBeVisible()

  await page.goto("/paint")
  await live(page)
  const canvas = page.locator("canvas")
  await canvas.tap({ position: { x: 60, y: 40 } })
  await expect(page.getByRole("button", { name: "Undo" })).toHaveAttribute("aria-disabled", "false")
})
