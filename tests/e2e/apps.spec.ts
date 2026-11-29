import type { Page } from "@playwright/test"
import { expect, live, openIcon, test, win } from "./helpers"

async function open(page: Page, href: string) {
  await page.goto(href)
  await live(page)
  const frame = win(page, href)
  await expect(frame.locator(".app-stage > :not(p.empty):not(.app-loading)").first()).toBeVisible()
  return frame
}

const taskbar = (page: Page) => page.getByRole("navigation", { name: "Open windows" })
const trayNotices = (page: Page) => page.getByRole("button", { name: /^Notifications/ })

test("every app is a real page with one heading and server text, loaded only when opened", async ({ page, request, errors }) => {
  void errors
  for (const path of ["/calculator", "/notes", "/paint", "/pictures", "/clock", "/tasks", "/trash", "/settings"]) {
    const html = await (await request.get(path)).text()
    expect(html.match(/<h1/g), path).toHaveLength(1)
    expect(html, path).toContain('class="empty"')
  }
  const scripts: Promise<string>[] = []
  page.on("response", (r) => r.url().endsWith(".js") && scripts.push(r.text().catch(() => "")))
  const loaded = async () => (await Promise.all(scripts)).join("")
  await page.goto("/")
  await live(page)
  expect(await loaded()).not.toContain("Answers you work out appear here.")
  await page.keyboard.press("Control+k")
  await page.getByRole("combobox").fill("calculator")
  await page.keyboard.press("Enter")
  await expect(page.getByText("Answers you work out appear here.")).toBeVisible()
  expect(await loaded()).toContain("Answers you work out appear here.")
})

test("the calculator takes the keyboard and keeps a history", async ({ page, errors }) => {
  void errors
  const frame = await open(page, "/calculator")
  await expect(frame.locator(".calc-screen")).toBeFocused()
  await page.keyboard.type("12*(3+4)")
  await expect(frame.locator(".calc-preview")).toHaveText("= 84")
  await page.keyboard.press("Enter")
  await expect(frame.locator(".calc-sum")).toHaveText("84")
  await frame.getByRole("button", { name: "Divide" }).click()
  await frame.getByRole("button", { name: "0", exact: true }).click()
  await frame.getByRole("button", { name: "Equals" }).click()
  await expect(frame.locator(".calc-preview")).toHaveText("That does not add up")
  await expect(frame.getByRole("region", { name: "History" })).toContainText("12×(3+4) = 84")
})

test("notes are the same files the terminal sees, and deleting goes to the trash", async ({ page, errors }) => {
  void errors
  // The moving wallpaper slows headless WebKit enough to stall a long test.
  await page.emulateMedia({ reducedMotion: "reduce" })
  const notes = await open(page, "/notes")
  await notes.getByRole("button", { name: "New note" }).click()
  await notes.getByRole("textbox", { name: "Text of untitled.txt" }).fill("milk and eggs")
  await notes.getByRole("button", { name: "Rename" }).click()
  await notes.getByRole("textbox", { name: "New name" }).fill("shopping.txt")
  await page.keyboard.press("Enter")
  await expect(notes.getByRole("button", { name: "shopping.txt" })).toHaveAttribute("aria-current", "true")

  await openIcon(page, "Terminal")
  const input = win(page, "/terminal").locator(".t-input textarea")
  await input.fill("cat ~/notes/shopping.txt")
  await input.press("Enter")
  await expect(win(page, "/terminal").getByRole("log")).toContainText("milk and eggs")
  await input.fill("echo from the shell > ~/notes/shell.txt")
  await input.press("Enter")

  await taskbar(page).getByRole("button", { name: /Notes/ }).click()
  await notes.getByRole("button", { name: "shell.txt" }).click()
  await expect(notes.getByRole("textbox", { name: "Text of shell.txt" })).toHaveValue("from the shell\n")
  await notes.getByRole("button", { name: "shopping.txt" }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Move to Trash" }).click()
  await expect(notes.getByRole("button", { name: "shopping.txt" })).toHaveCount(0)

  await notes.getByRole("link", { name: "Trash" }).click()
  const trash = win(page, "/trash")
  await expect(trash.getByRole("button", { name: "do-not-open.txt" })).toBeVisible()
  await trash.getByRole("button", { name: "shopping.txt" }).click()
  await trash.getByRole("button", { name: "Restore" }).click()
  await trash.getByRole("button", { name: "Empty Trash" }).click()
  await page.getByRole("dialog", { name: "Empty the Trash?" }).getByRole("button", { name: "Empty Trash" }).click()
  await expect(trash.getByRole("status")).toHaveText("The Trash is empty.")
  await taskbar(page).getByRole("button", { name: /Notes/ }).click()
  await expect(notes.getByRole("button", { name: "shopping.txt" })).toBeVisible()
})

test("paint draws from the keyboard, saves a picture and makes it the wallpaper", async ({ page, errors }) => {
  void errors
  const paint = await open(page, "/paint")
  const canvas = paint.locator("canvas")
  const pixel = () => canvas.evaluate((el: HTMLCanvasElement) => [...el.getContext("2d")!.getImageData(330, 220, 1, 1).data].slice(0, 3).join())
  expect(await pixel()).toBe("255,255,255")
  await expect(canvas).toBeFocused()
  for (const key of ["Space", "ArrowRight", "ArrowRight", "ArrowRight", "Space"]) await page.keyboard.press(key)
  expect(await pixel()).toBe("20,17,15")
  await page.keyboard.press("Control+z")
  expect(await pixel()).toBe("255,255,255")
  await page.keyboard.press("Control+y")
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + 40, box.y + 40)
  await page.mouse.down()
  await page.mouse.move(box.x + 120, box.y + 90, { steps: 4 })
  await page.mouse.up()
  await paint.getByRole("button", { name: "Save", exact: true }).click()
  await expect(paint.getByRole("status")).toContainText("Saved to Pictures as drawing-1.png")

  await paint.getByRole("link", { name: "Pictures" }).click()
  const pictures = win(page, "/pictures")
  await pictures.getByRole("button", { name: "drawing-1.png" }).click()
  await page.keyboard.press("ArrowRight")
  await expect(pictures.getByRole("status")).toContainText("avatar.png, 2 of 2")
  await page.keyboard.press("ArrowLeft")
  await pictures.getByRole("button", { name: "Set as wallpaper" }).click()
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "picture")
  await expect(page.locator(".wallpaper.desk")).toHaveCSS("background-image", /^url\("data:image\/png/)
  await pictures.getByRole("button", { name: "Move to Trash" }).click()
  await expect(pictures.getByRole("button", { name: "drawing-1.png" })).toHaveCount(0)
})

test("clock: tabs, the calendar by keyboard, the stopwatch and a timer that rings with the window closed", async ({ page, errors }) => {
  void errors
  const clock = await open(page, "/clock")
  await clock.getByRole("tab", { name: "Clock" }).press("ArrowRight")
  await expect(clock.getByRole("tab", { name: "Calendar" })).toHaveAttribute("aria-selected", "true")
  const today = clock.locator('.month button[aria-current="date"]')
  await today.focus()
  await page.keyboard.press("ArrowRight")
  await expect(clock.getByRole("status")).toContainText("1 day from now")
  await page.keyboard.press("PageDown")
  await expect(clock.locator('.month button[aria-pressed="true"]')).toBeFocused()

  await clock.getByRole("tab", { name: "Stopwatch" }).click()
  await clock.getByRole("button", { name: "Start" }).click()
  await expect(clock.getByRole("timer")).not.toHaveText("00:00.0")
  await clock.getByRole("button", { name: "Lap" }).click()
  await clock.getByRole("button", { name: "Stop" }).click()
  await expect(clock.getByRole("list", { name: "Laps" }).getByRole("listitem")).toHaveCount(1)

  await clock.getByRole("tab", { name: "Timer" }).click()
  await clock.getByLabel("Minutes").fill("0")
  await clock.getByLabel("Seconds").fill("1")
  await clock.getByRole("button", { name: "Start" }).click()
  await page.getByRole("button", { name: "Close Clock" }).click()
  await expect(page.locator(".toast")).toContainText("Timer finished")
  await expect(trayNotices(page)).toHaveAccessibleName("Notifications, 1 new")
})

test("the task manager shows the real windows and ends one", async ({ page, errors }) => {
  void errors
  await open(page, "/tasks")
  await openIcon(page, "About")
  await expect(win(page, "/about")).toBeVisible()
  await taskbar(page).getByRole("button", { name: /Task Manager/ }).click()
  const tasks = win(page, "/tasks")
  await expect(tasks.getByRole("row", { name: /About/ })).toContainText("open")
  await tasks.getByRole("button", { name: "About", exact: true }).click()
  await tasks.getByRole("button", { name: "End task" }).click()
  await expect(win(page, "/about")).toHaveCount(0)
  await expect(tasks.getByRole("row", { name: /About/ })).toHaveCount(0)
})

test("about this computer says what is true and seven taps unlock Administrator", async ({ page, errors }) => {
  void errors
  await page.goto("/system")
  await live(page)
  const about = win(page, "/system")
  await expect(about.getByText("1440 by 900 window")).toBeVisible()
  const version = about.getByRole("button", { name: /^\d+\.\d+\.\d+$/ })
  for (let i = 0; i < 7; i++) await version.click()
  await expect(page.locator(".toast")).toContainText("Administrator unlocked")
  await expect(about.getByRole("link", { name: "Administrator" })).toHaveAttribute("href", "/admin")
})

test("Files has places and a right click menu on its rows", async ({ page, errors }) => {
  void errors
  await page.goto("/files/home/liam")
  await live(page)
  const files = win(page, "/files/home/liam")
  await files.getByRole("row", { name: /about\.md/ }).click({ button: "right" })
  await page.getByRole("menuitem", { name: "Open", exact: false }).first().click()
  await expect(page).toHaveURL(/\/about$/)
  await taskbar(page).getByRole("button", { name: /liam/ }).click()
  await files.getByRole("navigation", { name: "Places" }).getByRole("link", { name: "Trash" }).click()
  await expect(win(page, "/trash")).toBeVisible()
})
