import type { Page } from "@playwright/test"
import { games } from "../../content/games"
import { base, expect, live, openIcon, test, win } from "./helpers"

const taskbar = (page: Page) => page.getByRole("navigation", { name: "Open windows" })

test("the start menu lists every app and game, with the power buttons", async ({ page, errors }) => {
  void errors
  await page.goto("/")
  await live(page)
  await page.getByRole("button", { name: "RejectOS menu, search apps" }).click()
  const apps = page.getByRole("group", { name: "Apps", exact: true })
  for (const name of ["About this computer", "Browser", "Calculator", "Clock", "Music", "Notes", "Paint", "Pictures", "Settings", "Task Manager", "Terminal", "Trash"]) {
    await expect(apps.getByRole("option", { name: new RegExp(`^${name}`) }), name).toHaveCount(1)
  }
  await expect(page.getByRole("group", { name: "Games" }).getByRole("option")).toHaveCount(games.length)
  await expect(page.getByRole("group", { name: "Power" }).getByRole("button")).toHaveText(["Lock", "Sleep", "Restart", "Shut down"])
  await apps.getByRole("option", { name: /^Calculator/ }).click()
  await expect(win(page, "/calculator")).toBeVisible()
})

base("a first visit is welcomed once, and the notification centre keeps it", async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem("rejectos:v1:booted", "1"))
  await page.goto("/")
  await expect(page.locator(".toast")).toContainText("Welcome to RejectOS")
  await page.getByRole("button", { name: "Notifications, 1 new" }).click()
  const centre = page.getByRole("dialog", { name: "Notifications" })
  await expect(centre).toContainText("Welcome to RejectOS")
  await centre.getByRole("button", { name: "Clear all" }).click()
  await expect(centre).toContainText("Nothing new.")
  await page.keyboard.press("Escape")
  await expect(centre).toBeHidden()
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeFocused()
  await page.reload()
  await live(page)
  await page.waitForTimeout(2600)
  await expect(page.locator(".toast")).toHaveCount(0)
})

test("the tray: volume is RejectOS's own, the network is openly pretend, the clock opens a calendar", async ({ page, errors }) => {
  void errors
  await page.goto("/")
  await live(page)
  await page.getByRole("button", { name: "Network (decoration)" }).click()
  const network = page.getByRole("dialog", { name: "Network" })
  await expect(network).toContainText("does not look at your real connection")
  await network.getByRole("button", { name: "LAN Before Time" }).click()
  await expect(page.locator(".toast")).toContainText("Nothing changed")

  await page.getByRole("button", { name: "RejectOS volume 40 percent" }).click()
  const volume = page.getByRole("dialog", { name: "Volume" })
  await volume.getByRole("slider", { name: "RejectOS volume" }).press("ArrowRight")
  await expect(volume.locator("output")).toHaveText("50%")
  await volume.getByRole("button", { name: "Mute" }).click()
  await expect(page.getByRole("button", { name: "RejectOS sounds are off" })).toBeVisible()

  await page.getByRole("button", { name: /open the calendar/ }).click()
  await expect(page.getByRole("dialog", { name: "Calendar" }).locator('.month button[aria-current="date"]')).toBeVisible()
})

test("taskbar previews and right click menus", async ({ page, errors }) => {
  void errors
  await page.goto("/about")
  await live(page)
  await openIcon(page, "Projects")
  await expect(win(page, "/projects")).toBeVisible()
  const about = taskbar(page).getByRole("button", { name: /About/ })
  await about.hover()
  const preview = page.locator(".preview")
  await expect(preview).toContainText("About")
  await expect(preview.locator(".win-body")).toHaveCount(1)
  // All of it sits above the taskbar.
  const shown = (await preview.boundingBox())!
  expect(shown.y + shown.height).toBeLessThanOrEqual((await page.locator(".status").boundingBox())!.y)
  await page.mouse.move(700, 100)
  await expect(preview).toHaveCount(0)

  await about.click({ button: "right" })
  await page.getByRole("menuitem", { name: "Close window" }).click()
  await expect(win(page, "/about")).toHaveCount(0)

  await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "Hire" }).click({ button: "right" })
  await page.getByRole("menuitem", { name: /^Open Enter/ }).click()
  await expect(win(page, "/hire")).toBeVisible()

  await page.mouse.click(1380, 60, { button: "right" })
  await page.getByRole("menuitem", { name: "Show desktop" }).click()
  await expect(win(page, "/hire")).toBeHidden()
})

test("settings change the desktop at once and are remembered", async ({ page, errors }) => {
  void errors
  await page.goto("/settings")
  await live(page)
  const settings = win(page, "/settings")
  const html = page.locator("html")
  await settings.getByLabel("Blue", { exact: true }).check()
  await settings.getByLabel("Blueprint").check()
  await settings.getByLabel("Large", { exact: true }).first().check()
  await expect(html).toHaveAttribute("data-accent", "blue")
  await expect(html).toHaveAttribute("data-wallpaper", "blueprint")
  await expect(html).toHaveAttribute("data-icons", "large")
  await expect(settings.getByLabel("Arcade")).toHaveCount(0)

  await settings.getByRole("tab", { name: "Appearance" }).press("ArrowDown")
  await settings.getByLabel("Single click").check()
  await page.getByRole("navigation", { name: "Apps" }).getByRole("link", { name: "About", exact: true }).click()
  await expect(win(page, "/about")).toBeVisible()
  await taskbar(page).getByRole("button", { name: /Settings/ }).click()
  await settings.getByRole("tab", { name: "Date and time" }).click()
  await settings.getByLabel("24 hour").check()
  await expect(page.locator(".st-clock time")).toHaveText(/^\d\d:\d\d$/)
  await settings.getByRole("tab", { name: "Keyboard" }).click()
  await expect(settings.getByText("Ctrl+K")).toBeVisible()

  await page.reload()
  await live(page)
  await expect(html).toHaveAttribute("data-accent", "blue")
  await expect(page.locator(".st-clock time")).toHaveText(/^\d\d:\d\d$/)

  await settings.getByRole("tab", { name: "Storage" }).click()
  await settings.getByRole("button", { name: "Erase everything" }).click()
  await page.getByRole("dialog", { name: /Erase everything/ }).getByRole("button", { name: "Erase everything" }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(html).toHaveAttribute("data-accent", "signal")
})

test("lock, sleep and shut down can always be left", async ({ page, errors }) => {
  void errors
  await page.goto("/about")
  await live(page)
  const power = async (name: string) => {
    await page.getByRole("button", { name: "Power", exact: true }).click()
    await page.getByRole("menuitem", { name, exact: true }).click()
  }
  await power("Lock")
  const lock = page.getByRole("dialog", { name: "Lock screen" })
  await expect(lock.getByRole("button", { name: "Enter" })).toBeFocused()
  await expect(lock.locator("input")).toHaveCount(0)
  await page.keyboard.press("Enter")
  await expect(lock).toHaveCount(0)
  await expect(win(page, "/about")).toBeVisible()

  await power("Sleep")
  await expect(page.getByRole("button", { name: "Wake RejectOS" })).toBeFocused()
  await page.keyboard.press("a")
  await expect(lock).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(lock).toHaveCount(0)

  await power("Shut down")
  await page.getByRole("button", { name: "Power on" }).click()
  await page.getByRole("dialog", { name: "Restarting RejectOS" }).getByRole("button").click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator("dialog[open]")).toHaveCount(0)
})

test("the cheat code unlocks a wallpaper and the panic is plainly a joke", async ({ page, errors }) => {
  void errors
  await page.goto("/")
  await live(page)
  for (const key of ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]) await page.keyboard.press(key)
  await expect(page.locator("html")).toHaveAttribute("data-wallpaper", "arcade")
  await expect(page.locator(".toast")).toContainText("Secret wallpaper unlocked")
  await page.keyboard.type("pink")
  await expect(page.locator("html")).toHaveAttribute("data-pink", "yes")

  await openIcon(page, "Terminal")
  const input = win(page, "/terminal").locator(".t-input textarea")
  await input.fill("panic")
  await input.press("Enter")
  const panic = page.getByRole("dialog", { name: "A pretend kernel panic" })
  await expect(panic).toContainText("This is a joke")
  await page.keyboard.press("Escape")
  await expect(panic).toHaveCount(0)
})

test("the screensaver starts after the chosen quiet spell, and input puts it off", async ({ page, errors }) => {
  void errors
  await page.addInitScript(() => localStorage.setItem("rejectos:v1:saver", "1"))
  await page.clock.install()
  await page.goto("/about")
  await live(page)
  const saver = page.getByRole("button", { name: "Wake RejectOS" })
  await page.clock.runFor(40_000)
  await page.keyboard.press("Shift")
  await page.clock.runFor(40_000)
  await expect(saver).toHaveCount(0)
  await page.clock.runFor(25_000)
  await expect(saver).toBeVisible()
})

test("with the screensaver off nothing sleeps, and restart without the boot log goes straight home", async ({ page, errors }) => {
  void errors
  await page.addInitScript(() => {
    localStorage.setItem("rejectos:v1:saver", "off")
    localStorage.setItem("rejectos:v1:bootlog", "off")
  })
  await page.clock.install()
  await page.goto("/about")
  await live(page)
  await page.clock.runFor(31 * 60_000)
  await expect(page.locator("dialog[open]")).toHaveCount(0)
  await page.getByRole("button", { name: "Power", exact: true }).click()
  await page.getByRole("menuitem", { name: "Restart", exact: true }).click()
  await expect(page).toHaveURL(/\/$/)
  await expect(page.locator("dialog[open]")).toHaveCount(0)
})
