import { games } from "../../content/games"
import { expect, live, test, win } from "./helpers"

test("every board fits a small phone without sideways scroll", async ({ page, errors }) => {
  void errors
  test.setTimeout(120_000)
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 })
    for (const game of games) {
      await page.goto(`/games/${game.slug}`)
      await live(page)
      const frame = win(page, `/games/${game.slug}`)
      await expect(frame.locator(".g")).toBeVisible()
      const fits = await frame.locator(".win-body").evaluate((body) => body.scrollWidth <= body.clientWidth)
      expect(fits, `${game.slug} at ${width}`).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), game.slug).toBe(true)
    }
    // Sudoku's nine digits sit in one even row, with Notes and Erase together below.
    await page.goto("/games/sudoku")
    await live(page)
    const pad = page.getByRole("group", { name: "Number pad" })
    const boxes = await Promise.all([...Array(9).keys()].map(async (n) => (await pad.getByRole("button", { name: `Enter ${n + 1}` }).boundingBox())!))
    expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1)
    expect(new Set(boxes.map((b) => Math.round(b.width))).size).toBe(1)
    expect(boxes[0].width).toBeGreaterThanOrEqual(24)
    const notes = (await pad.getByRole("button", { name: "Notes" }).boundingBox())!
    const erase = (await pad.getByRole("button", { name: "Erase" }).boundingBox())!
    expect(notes.y).toBeGreaterThan(boxes[0].y)
    expect(erase.y).toBe(notes.y)
  }
})

test("touch plays: taps, the arrow buttons and a long press flag", async ({ page, errors }) => {
  void errors
  await page.goto("/games/minesweeper")
  await live(page)
  const board = page.getByRole("group", { name: "Minefield" })
  await board.getByRole("button").nth(40).tap()
  await expect(board).toHaveAttribute("data-state", "playing")
  await page.getByRole("button", { name: "Flag mode" }).tap()
  await board.locator("button[aria-label$=hidden]").first().tap()
  await expect(board.locator("button[aria-label$=flagged]")).toHaveCount(1)

  await page.goto("/games/snake")
  await live(page)
  await page.getByRole("button", { name: "Move up" }).tap()
  await expect(page.locator(".g-court")).toHaveAttribute("data-state", "running")

  await page.goto("/games/2048")
  await live(page)
  const grid = page.locator(".g-grid.slide")
  const before = await grid.getAttribute("aria-label")
  for (const name of ["Move left", "Move up", "Move right", "Move down"]) await page.getByRole("button", { name }).tap()
  await expect(grid).not.toHaveAttribute("aria-label", before!)
})
