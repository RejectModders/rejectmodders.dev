import type { Page } from "@playwright/test"
import { games } from "../../content/games"
import { expect, live, openIcon, test, win } from "./helpers"

async function open(page: Page, slug: string) {
  await page.goto(`/games/${slug}`)
  await live(page)
  const frame = win(page, `/games/${slug}`)
  await expect(frame.locator(".g")).toBeVisible()
  return frame
}

/** Opens a game with the page's clock in the test's hands, so a busy machine cannot move it on. */
async function openStopped(page: Page, slug: string) {
  await page.clock.install()
  const frame = await open(page, slug)
  await page.clock.pauseAt(Date.now() + 60_000)
  return frame
}

const stat = (page: Page, name: string) => page.locator(`.g-stats div:has(dt:text-is("${name}")) dd`)

test("a game's code is fetched only when it is opened", async ({ page, errors }) => {
  void errors
  const scripts: Promise<string>[] = []
  page.on("response", (r) => r.url().endsWith(".js") && scripts.push(r.text().catch(() => "")))
  const loaded = async () => (await Promise.all(scripts)).join("")
  await page.goto("/")
  await live(page)
  await openIcon(page, "Games")
  await expect(win(page, "/games")).toBeVisible()
  await page.waitForLoadState("networkidle")
  expect(await loaded()).not.toContain("Dig any square to start.")
  await win(page, "/games").getByRole("link", { name: "Minesweeper" }).click()
  await expect(page.getByRole("group", { name: "Minefield" })).toBeVisible()
  expect(await loaded()).toContain("Dig any square to start.")
})

test("every game draws its board, takes the focus and keeps its help text", async ({ page, errors }) => {
  void errors
  test.setTimeout(120_000)
  for (const game of games) {
    const frame = await open(page, game.slug)
    await expect(frame.getByRole("heading", { level: 1, name: game.name })).toBeVisible()
    await expect.poll(() => page.evaluate(() => Boolean(document.activeElement?.closest(".app-stage"))), { message: game.slug }).toBe(true)
    await frame.getByText("How to play and controls").click()
    await expect(frame.getByText(game.keyboard)).toBeVisible()
  }
})

test("the server renders the rules for visitors without the board", async ({ request }) => {
  const html = await (await request.get("/games/sudoku")).text()
  expect(html).toContain("Every row, column and 3 by 3 box")
  expect(html.match(/<h1/g)).toHaveLength(1)
})

test("minesweeper by keyboard and mouse", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "minesweeper")
  const board = frame.getByRole("group", { name: "Minefield" })
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("ArrowDown")
  await page.keyboard.press("Enter")
  await expect(board).toHaveAttribute("data-state", "playing")
  const hidden = board.locator("button[aria-label$=hidden]").first()
  await hidden.focus()
  await page.keyboard.press("f")
  await expect(stat(page, "Mines")).toHaveText("9")
  await board.locator("button[aria-label$=flagged]").click({ button: "right" })
  await expect(stat(page, "Mines")).toHaveText("10")
})

test("snake starts, pauses and ends at the wall", async ({ page, errors }) => {
  void errors
  const frame = await openStopped(page, "snake")
  const court = frame.locator(".g-court")
  await expect(court).toBeFocused()
  await page.keyboard.press("ArrowUp")
  await expect(court).toHaveAttribute("data-state", "running")
  await page.keyboard.press("Space")
  await expect(court).toHaveAttribute("data-state", "paused")
  await page.keyboard.press("Space")
  await page.clock.runFor(10_000)
  await expect(court).toHaveAttribute("data-state", "over")
  await expect(frame.getByRole("status")).toContainText("Crashed")
  await frame.getByRole("button", { name: "Play again" }).click()
  await expect(court).toHaveAttribute("data-state", "running")
  // Looking elsewhere pauses it.
  await page.getByRole("button", { name: "Minimise Snake" }).click()
  await page.getByRole("navigation", { name: "Open windows" }).getByRole("button", { name: /Snake/ }).click()
  await expect(court).toHaveAttribute("data-state", "paused")
})

test("tic-tac-toe answers every move", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "tic-tac-toe")
  await page.keyboard.press("Enter")
  await expect(frame.locator('[data-mark="X"]')).toHaveCount(1)
  await expect(frame.locator('[data-mark="O"]')).toHaveCount(1)
})

test("2048 slides with arrows and keeps a best score", async ({ page, errors }) => {
  void errors
  await open(page, "2048")
  for (let i = 0; i < 12; i++) for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) await page.keyboard.press(key)
  const score = Number(await stat(page, "Score").textContent())
  expect(score).toBeGreaterThan(0)
  await expect(stat(page, "Best")).toHaveText(String(score))
  await page.reload()
  await expect(stat(page, "Best")).toHaveText(String(score))
})

test("pong moves on a key and pauses", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "pong")
  const court = frame.locator(".g-court")
  const paddle = court.locator("rect").first()
  const before = Number(await paddle.getAttribute("y"))
  await page.keyboard.down("ArrowUp")
  await expect(court).toHaveAttribute("data-state", "running")
  await expect.poll(async () => Number(await paddle.getAttribute("y"))).toBeLessThan(before)
  await page.keyboard.up("ArrowUp")
  await page.keyboard.press("p")
  await expect(court).toHaveAttribute("data-state", "paused")
})

test("memory match turns two cards by keyboard", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "memory-match")
  await page.keyboard.press("Enter")
  await page.keyboard.press("ArrowRight")
  await page.keyboard.press("Enter")
  await expect(stat(page, "Turns")).toHaveText("1")
  await expect(frame.getByRole("button", { name: /^Card 2: (?!face down)/ })).toBeVisible()
})

test("simon says plays a pad and accepts it back", async ({ page, errors }) => {
  void errors
  const frame = await openStopped(page, "simon-says")
  await frame.getByRole("button", { name: "Start", exact: true }).click()
  // The first pad lights after a moment and stays lit briefly.
  await page.clock.runFor(700)
  const lit = frame.locator(".g-grid.simon [data-lit]")
  await expect(lit).toHaveCount(1)
  const pad = Number(await lit.getAttribute("data-pad"))
  await page.clock.runFor(1_000)
  await expect(frame.getByRole("group", { name: /^Pads/ })).toHaveAttribute("data-state", "repeat")
  await page.keyboard.press(String(pad + 1))
  await page.clock.runFor(1_000)
  await expect(stat(page, "Round")).toHaveText("2")
})

test("math sprint takes a right answer", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "math-sprint")
  await frame.getByRole("button", { name: "Start" }).click()
  const [a, op, b] = (await frame.locator(".g-question").textContent())!.split(" ")
  const answer = { "+": +a + +b, "-": +a - +b, "×": +a * +b, "÷": +a / +b }[op]!
  await page.keyboard.type(String(answer))
  await expect(stat(page, "Solved")).toHaveText("1")
})

test("sudoku writes digits and notes into empty squares only", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "sudoku")
  const board = frame.getByRole("group", { name: "Sudoku grid" })
  const empty = board.locator("button[aria-label$=empty]").first()
  const label = (await empty.getAttribute("aria-label"))!.replace(": empty", "")
  const square = board.getByRole("button", { name: new RegExp(`^${label}:`) })
  await square.focus()
  await page.keyboard.press("n")
  await page.keyboard.press("3")
  await expect(square).toHaveAccessibleName(`${label}: notes 3`)
  await frame.getByRole("button", { name: "Notes", exact: true }).click()
  await frame.getByRole("button", { name: "Erase" }).click()
  await square.press("5")
  await expect(square).toHaveAccessibleName(new RegExp(`^${label}: 5`))
  const given = board.locator("button[data-given]").first()
  const text = await given.textContent()
  await given.press("Backspace")
  await expect(given).toHaveText(text!)
})

test("fifteen puzzle and lights out count moves", async ({ page, errors }) => {
  void errors
  const fifteen = await open(page, "fifteen")
  for (const key of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) await page.keyboard.press(key)
  await expect(stat(page, "Moves")).not.toHaveText("0")
  await expect(fifteen.locator(".g-cell")).toHaveCount(15)
  const lights = await open(page, "lights-out")
  await page.keyboard.press("Enter")
  await expect(lights.locator(".g-stats").getByText("1", { exact: true })).toHaveCount(2)
})

test("make 24 joins numbers and undoes", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "make-24")
  await expect(frame.locator(".g-card")).toHaveCount(4)
  await page.keyboard.press("1")
  await page.keyboard.press("+")
  await page.keyboard.press("2")
  await expect(frame.locator(".g-card")).toHaveCount(3)
  await page.keyboard.press("Backspace")
  await expect(frame.locator(".g-card")).toHaveCount(4)
  await frame.getByRole("button", { name: "Show an answer" }).click()
  await expect(frame.getByRole("status")).toContainText("One way:")
})
