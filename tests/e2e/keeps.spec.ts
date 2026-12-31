import type { Page } from "@playwright/test"
import { expect, focused, live, openIcon, test, win } from "./helpers"

// What the desktop keeps: saved work, windows within reach and the visitor's place.
const taskbar = (page: Page) => page.getByRole("navigation", { name: "Open windows" })

async function open(page: Page, href: string) {
  await page.goto(href)
  await live(page)
  return win(page, href)
}

async function drag(page: Page, href: string, dx: number, dy: number) {
  const bar = (await win(page, href).locator(".win-bar").boundingBox())!
  await page.mouse.move(bar.x + 200, bar.y + 15)
  await page.mouse.down()
  await page.mouse.move(bar.x + 200 + dx, bar.y + 15 + dy, { steps: 6 })
  await page.mouse.up()
}

test("two tabs keep each other's notes", async ({ page, context, errors }) => {
  void errors
  const first = await open(page, "/notes")
  await first.getByRole("button", { name: "New note" }).click()
  await first.getByRole("textbox", { name: "Text of untitled.txt" }).fill("from the first tab")

  const other = await context.newPage()
  const second = await open(other, "/notes")
  await second.getByRole("button", { name: "New note" }).click()
  await second.getByRole("textbox", { name: "Text of untitled-2.txt" }).fill("from the second tab")

  await expect(first.getByRole("button", { name: "untitled-2.txt" })).toBeVisible()
  await first.getByRole("textbox", { name: "Text of untitled.txt" }).fill("still the first tab")
  await other.reload()
  await live(other)
  await second.getByRole("button", { name: "untitled-2.txt" }).click()
  await expect(second.getByRole("textbox", { name: "Text of untitled-2.txt" })).toHaveValue("from the second tab")
})

test("a window stays within reach when the browser shrinks", async ({ page, errors }) => {
  void errors
  const about = await open(page, "/about")
  await drag(page, "/about", 700, 200)
  expect((await about.boundingBox())!.x).toBeGreaterThan(900)
  await page.setViewportSize({ width: 1024, height: 700 })
  await expect.poll(async () => (await about.boundingBox())!.x).toBeLessThanOrEqual(1024 - 48)
})

test("the front window comes back where it was, and maximised if it was", async ({ page, errors }) => {
  void errors
  const about = await open(page, "/about")
  await drag(page, "/about", -120, 60)
  const place = await about.boundingBox()
  await page.reload()
  await live(page)
  expect(await about.boundingBox()).toEqual(place)
  await about.getByRole("button", { name: "Maximise About" }).click()
  await page.reload()
  await live(page)
  await expect(about).toHaveAttribute("data-mode", "max")
})

test("Maximise in the taskbar brings a window forward, even one not shown since a reload", async ({ page, errors }) => {
  void errors
  await open(page, "/about")
  await openIcon(page, "Projects")
  await expect(page).toHaveURL(/\/projects$/)
  await page.reload()
  await live(page)
  const maximise = async (name: RegExp) => {
    await taskbar(page).getByRole("button", { name }).click({ button: "right" })
    await page.getByRole("menuitem", { name: "Maximise" }).click()
  }
  await maximise(/About/)
  await expect(focused(page)).toHaveAttribute("data-win", "/about")
  await expect(win(page, "/about")).toHaveAttribute("data-mode", "max")
  await expect(page).toHaveURL(/\/about$/)
  await maximise(/Projects/)
  await expect(focused(page)).toHaveAttribute("data-win", "/projects")
  await expect(page).toHaveURL(/\/projects$/)
})

test("a question in a window that is put away does not block the page", async ({ page, errors }) => {
  void errors
  const trash = await open(page, "/trash")
  const ask = trash.getByRole("button", { name: "Empty Trash" })
  await ask.click()
  await expect(page.locator("dialog[open]")).toHaveCount(1)
  await page.keyboard.press("Alt+Shift+ArrowDown")
  await expect(trash).toBeHidden()
  await expect(page.locator("dialog[open]")).toHaveCount(0)
  await taskbar(page).getByRole("button", { name: /Trash/ }).click()
  await expect(ask).toBeVisible()
  await expect(page.locator("dialog[open]")).toHaveCount(0)

  // On a tablet, Back puts the app away.
  await page.setViewportSize({ width: 820, height: 1180 })
  await page.goto("/")
  await live(page)
  await page.locator('.dock a[href="/trash"], .icons a[href="/trash"]').first().evaluate((a: HTMLElement) => a.click())
  await ask.click()
  await expect(page.locator("dialog[open]")).toHaveCount(1)
  await page.goBack()
  await expect(trash).toBeHidden()
  await expect(page.locator("dialog[open]")).toHaveCount(0)
})

test("the keyboard keeps its place in Notes and in the Browser", async ({ page, errors }) => {
  void errors
  const notes = await open(page, "/notes")
  await notes.getByRole("button", { name: "New note" }).click()
  // A new note takes the keyboard a frame later, which would undo the next step.
  await expect(notes.getByRole("textbox", { name: "Text of untitled.txt" })).toBeFocused()
  await notes.getByRole("button", { name: "Rename" }).focus()
  await page.keyboard.press("Enter")
  await page.keyboard.press("Escape")
  const row = (name: string) => notes.getByRole("listitem").getByRole("button", { name })
  await expect(row("untitled.txt")).toBeFocused()
  await page.keyboard.press("F2")
  await notes.getByRole("textbox", { name: "New name" }).fill("kept.txt")
  await page.keyboard.press("Enter")
  await expect(row("kept.txt")).toBeFocused()
  const left = (await notes.getByRole("listitem").count()) - 1
  await page.keyboard.down("Delete")
  await expect(row("kept.txt")).toHaveCount(0)
  await expect(notes.locator('[aria-current="true"]')).toBeFocused()
  // Holding the key down deletes one note, not all of them.
  await page.keyboard.down("Delete")
  await page.keyboard.up("Delete")
  await expect(notes.getByRole("listitem")).toHaveCount(left)

  const browser = await open(page, "/browser")
  await browser.getByRole("link", { name: "Resume", exact: true }).focus()
  await page.keyboard.press("Enter")
  await expect(browser.locator(".paper")).toBeVisible()
  await expect(browser.locator(".web-view")).toBeFocused()
})

test("waking from the screensaver returns to what had focus", async ({ page, errors }) => {
  void errors
  await page.addInitScript(() => localStorage.setItem("rejectos:v1:saver", "1"))
  await page.clock.install()
  const notes = await open(page, "/notes")
  await notes.getByRole("button", { name: "New note" }).click()
  const text = notes.getByRole("textbox", { name: "Text of untitled.txt" })
  await page.clock.runFor(100)
  await expect(text).toBeFocused()
  await page.clock.runFor(61_000)
  await expect(page.getByRole("button", { name: "Wake RejectOS" })).toBeFocused()
  await page.keyboard.press("a")
  await expect(page.getByRole("dialog", { name: "Lock screen" }).getByRole("button", { name: "Enter" })).toBeFocused()
  await page.keyboard.press("Enter")
  await page.clock.runFor(100)
  await expect(text).toBeFocused()
})

test("a notification leaves by itself after an earlier one was closed with the mouse", async ({ page, errors }) => {
  void errors
  await page.clock.install()
  const settings = await open(page, "/settings")
  await page.clock.runFor(3000)
  await settings.getByRole("tab", { name: "Sound" }).click()
  const send = settings.getByRole("button", { name: "Send a test" })
  const toast = page.locator(".toast")
  await send.click()
  await toast.getByRole("button").last().click()
  await expect(toast).toHaveCount(0)
  // From the keyboard, so the pointer never crosses the second one.
  await page.mouse.move(5, 5)
  await send.focus()
  await page.keyboard.press("Enter")
  await expect(toast).toHaveCount(1)
  await page.clock.runFor(8000)
  await expect(toast).toHaveCount(0)
})
