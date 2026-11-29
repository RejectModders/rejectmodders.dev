import type { Page } from "@playwright/test"
import { expect, live, test, win } from "./helpers"

async function terminal(page: Page) {
  await page.goto("/terminal")
  await live(page)
  const frame = win(page, "/terminal")
  const input = frame.locator(".tty-session:not([hidden]) .t-input textarea")
  const log = frame.locator(".tty-session:not([hidden])").getByRole("log")
  const run = async (line: string) => {
    await input.fill(line)
    await input.press("Enter")
  }
  return { frame, input, log, run }
}

test("without JavaScript the terminal page still reads", async ({ request }) => {
  const html = await (await request.get("/terminal")).text()
  expect(html).toContain("Welcome to RejectOS")
  expect(html).toContain("better known online as RejectModders")
  expect(html.match(/<h1[\s>]/g)?.length).toBe(1)
})

test("the window is a terminal: prompt focused, output in a log, history and completion", async ({ page, errors }) => {
  void errors
  const { frame, input, log, run } = await terminal(page)
  await expect(input).toBeFocused()
  await expect(log).toContainText("Welcome to RejectOS")
  // Moving focus to the window must not take the prompt out of the Tab order.
  await page.getByRole("navigation", { name: "Open windows" }).getByRole("button", { name: /Terminal/ }).click()
  await page.getByRole("navigation", { name: "Open windows" }).getByRole("button", { name: /Terminal/ }).click()
  await expect(input).toBeFocused()
  await expect(input).not.toHaveAttribute("tabindex")
  await run("pwd")
  await expect(log).toContainText("liam@rejectos:~$ pwd")
  await expect(log).toContainText("/home/liam")

  await input.fill("cat ab")
  await input.press("Tab")
  await expect(input).toHaveValue("cat about.md ")
  await input.press("Enter")
  await expect(log).toContainText("# Liam Henry (RejectModders)")

  await input.press("ArrowUp")
  await expect(input).toHaveValue("cat about.md ")
  await input.press("ArrowUp")
  await expect(input).toHaveValue("pwd")
  await input.press("Control+c")
  await expect(log).toContainText("pwd^C")
  await expect(input).toHaveValue("")

  await input.press("Control+r")
  await page.keyboard.type("pw")
  await expect(frame.locator(".t-input")).toContainText("(reverse-i-search)`pw': pwd")
  await page.keyboard.press("Enter")
  await expect(log.getByText("/home/liam", { exact: true })).toHaveCount(2)

  await input.press("Control+l")
  await expect(log.locator(".t-line")).toHaveCount(0)

  await run("cd projects")
  await expect(frame.locator(".t-prompt")).toHaveText("liam@rejectos:~/projects$ ")
})

test("output is text, and addresses in it are links", async ({ page, errors }) => {
  void errors
  const { log, run } = await terminal(page)
  await run("echo '<img src=x onerror=alert(1)>'")
  await expect(log).toContainText("<img src=x onerror=alert(1)>")
  await expect(log.locator("img")).toHaveCount(0)
  await run("cat contact.md")
  await expect(log.getByRole("link", { name: "liam@rejectmodders.dev" })).toHaveAttribute("href", "mailto:liam@rejectmodders.dev")
  await expect(log.getByRole("link", { name: "https://is-it.pink" })).toHaveAttribute("target", "_blank")
})

test("pager, window monitor and editor take over the terminal and give it back", async ({ page, errors }) => {
  void errors
  const { frame, input, log, run } = await terminal(page)
  await run("man grep")
  const pager = frame.getByRole("document", { name: "Pager: man grep" })
  await expect(pager).toBeFocused()
  await expect(pager).toContainText("SYNOPSIS")
  await page.keyboard.press("q")
  await expect(pager).toHaveCount(0)
  await expect(input).toBeFocused()

  await run("top")
  const monitor = frame.getByLabel("Window monitor")
  await expect(monitor).toContainText("Windows: 1 total")
  await expect(monitor.getByRole("button", { name: "Terminal" })).toBeVisible()
  await page.keyboard.press("q")
  await expect(input).toBeFocused()

  await run("nano ~/notes/todo.txt")
  const editor = frame.getByRole("textbox", { name: "Editing ~/notes/todo.txt" })
  await expect(editor).toBeFocused()
  await page.keyboard.type("water the plants")
  await page.keyboard.press("Control+o")
  await expect(frame.getByText("[ Wrote 1 line ]")).toBeVisible()
  await page.keyboard.type("\nand more")
  await page.keyboard.press("Control+x")
  await page.keyboard.press("y")
  await expect(input).toBeFocused()
  await run("cat notes/todo.txt")
  await expect(log).toContainText("and more")

  await page.reload()
  await live(page)
  await run("grep plants notes/todo.txt")
  await expect(log).toContainText("water the plants")
})

test("it opens windows, closes them by process id and has tabs and colours", async ({ page, errors }) => {
  void errors
  const { frame, input, log, run } = await terminal(page)
  await run("open about")
  await expect(page).toHaveURL(/\/about$/)
  await expect(win(page, "/about")).toBeVisible()

  await page.getByRole("navigation", { name: "Open windows" }).getByRole("button", { name: /Terminal/ }).click()
  await run("ps")
  const row = await log.locator(".t-line").filter({ hasText: "/about" }).last().innerText()
  await run(`kill ${row.trim().split(" ")[0]}`)
  await expect(win(page, "/about")).toHaveCount(0)

  await frame.getByRole("button", { name: "New tab" }).click()
  await expect(input).toBeFocused()
  await expect(log).not.toContainText("open about")
  await run("exit")
  await expect(frame.getByRole("button", { name: /^Close tab/ })).toHaveCount(1)
  await expect(log).toContainText("open about")

  await frame.getByRole("button", { name: "Terminal settings" }).click()
  await page.getByRole("menuitemradio", { name: "Colours: paper" }).click()
  await expect(frame.locator(".tty")).toHaveAttribute("data-scheme", "paper")
  await run("fontsize 18")
  await expect(frame.locator(".tty")).toHaveCSS("font-size", "18px")
  await run("exit")
  await expect(win(page, "/terminal")).toHaveCount(0)
})
