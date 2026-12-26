// Phone, tablet and desktop: which shell shows, and what the phone and tablet
// ones do. Widths and pointers are set here, so every engine runs the same sizes.
import type { Locator, Page } from "@playwright/test"
import { apps, desktopLinks } from "../../lib/registry"
import { check } from "./axe"
import { expect, live, test, win } from "./helpers"

const phone = { viewport: { width: 375, height: 812 }, hasTouch: true }
const tablet = { viewport: { width: 768, height: 1024 }, hasTouch: true }
const wideTablet = { viewport: { width: 1024, height: 768 }, hasTouch: true }
const mouse = { viewport: { width: 1280, height: 800 }, hasTouch: false }
// Playwright's Firefox does not report a touch screen as a coarse pointer.
const NO_COARSE = "no coarse pointer emulation in Firefox"

const shell = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--shell").trim())
const fits = async (page: Page, what = page.url()) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `sideways scroll: ${what}`).toBe(true)
const appsNav = (page: Page) => page.getByRole("navigation", { name: "Apps" })
const icon = (page: Page, name: string) => appsNav(page).getByRole("link", { name, exact: true })
const dots = (page: Page) => page.getByRole("group", { name: "Home screens" }).getByRole("button")
const current = (page: Page) => dots(page).and(page.locator("[aria-current]"))
const scrolled = (page: Page) => page.locator(".pager").evaluate((el) => Math.round(el.scrollLeft / el.clientWidth))
const homeBar = (page: Page) => page.getByRole("button", { name: "Go to the home screen" })
const divider = (page: Page) => page.getByRole("separator", { name: "Resize the two apps" })
const box = async (l: Locator) => (await l.boundingBox())!

async function start(page: Page, path = "/") {
  await page.goto(path)
  await live(page)
}

/** Turns to a home screen; the others are inert. A click on an icon that is still
 *  sliding makes Playwright scroll it to an edge, which snaps to another screen. */
async function turnTo(page: Page, screen: number) {
  await dots(page).nth(screen).click()
  await expect.poll(() => page.locator(".pager").evaluate((el) => el.scrollLeft / el.clientWidth)).toBe(screen)
}

/** Puts a second app beside the one in front, through its app bar and the search. */
async function split(page: Page, left: string, second: string) {
  await page.getByRole("button", { name: `Open another app beside ${left}` }).click()
  const search = page.getByRole("combobox", { name: "Search apps and pages" })
  await expect(search).toHaveAttribute("placeholder", "Choose a second app")
  await search.fill(second)
  await search.press("Enter")
  await expect(page.locator(".win[data-pane]")).toHaveCount(2)
}

test.describe("which shell shows", () => {
  for (const [width, height, expected] of [[375, 812, "phone"], [599, 900, "phone"], [600, 900, "tablet"], [1023, 768, "tablet"], [1024, 768, "desktop"], [1280, 800, "desktop"]] as const) {
    test(`mouse at ${width} by ${height} is the ${expected}`, async ({ page, errors }) => {
      void errors
      await page.setViewportSize({ width, height })
      await start(page)
      expect(await shell(page)).toBe(expected)
      const desktop = expected === "desktop"
      await expect(page.getByRole("contentinfo", { name: desktop ? "Taskbar" : "Status bar" })).toBeVisible()
      await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible({ visible: !desktop })
      await expect(page.locator(".dock-item:visible")).toHaveCount(desktop ? 0 : expected === "phone" ? 4 : 7)
      await expect(page.locator(".widget-id")).toBeVisible({ visible: !desktop })
      await expect(page.locator(".widget-now")).toBeVisible({ visible: expected === "tablet" })
      await expect(page.locator(".widget-featured")).toBeVisible({ visible: expected === "tablet" })
      await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(desktop ? 0 : 1)
      await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam Henry")
      await fits(page)
    })
  }

  test.describe("touch", () => {
    test.use(wideTablet)
    test.skip(({ browserName }) => browserName === "firefox", NO_COARSE)

    test("a tablet up to 1366 wide, a phone when there is little height, a desktop above", async ({ page, errors }) => {
      void errors
      await start(page)
      for (const [width, height, expected] of [[1024, 768, "tablet"], [1366, 1024, "tablet"], [844, 390, "phone"], [375, 812, "phone"], [1440, 900, "desktop"], [768, 1024, "tablet"]] as const) {
        await page.setViewportSize({ width, height })
        await expect.poll(() => shell(page), { message: `${width} by ${height}` }).toBe(expected)
        await expect(page.getByRole("contentinfo", { name: expected === "desktop" ? "Taskbar" : "Status bar" })).toBeVisible()
        await fits(page, `${width} by ${height}`)
      }
    })
  })

  test("the desktop keeps its icons in the same order", async ({ page, errors }) => {
    void errors
    await page.setViewportSize(mouse.viewport)
    await start(page)
    const names = await appsNav(page).locator("li[data-desk] .icon-label").allTextContents()
    expect(names).toEqual([...apps.filter((a) => a.desktop).map((a) => a.name), ...desktopLinks.map((l) => l.name)])
    await expect(appsNav(page).getByRole("link")).toHaveCount(names.length)
    for (const gone of [".homebar", ".widgets", ".page-title", ".dock"]) await expect(page.locator(gone).first()).toBeHidden()
  })
})

for (const [name, use] of [["phone at 375", phone], ["tablet at 768", tablet], ["tablet at 1024", wideTablet]] as const) {
  test.describe(name, () => {
    test.use(use)
    test.skip(({ browserName }) => use === wideTablet && browserName === "firefox", NO_COARSE)

    test("screens move by swipe, dots and arrow keys, and only the one in view takes focus", async ({ page, browserName, errors }) => {
      void errors
      await start(page)
      await expect(dots(page)).toHaveCount(3)
      await expect(current(page)).toHaveAccessibleName("Screen 1, Home")
      const pages = page.locator(".home-page")
      await expect(pages.nth(1)).toHaveAttribute("inert", "")
      await expect(pages.nth(0)).not.toHaveAttribute("inert")

      // A swipe is the page scrolling; the dots follow it.
      await page.locator(".pager").hover()
      await page.mouse.wheel(use.viewport.width, 0)
      await expect(current(page)).toHaveAccessibleName("Screen 2, Apps and games")
      expect(await scrolled(page)).toBe(1)
      await expect(pages.nth(0)).toHaveAttribute("inert", "")

      await dots(page).nth(2).click()
      await expect.poll(() => scrolled(page)).toBe(2)
      await expect(current(page)).toHaveAccessibleName("Screen 3, System")
      await page.keyboard.press("ArrowLeft")
      await expect.poll(() => scrolled(page)).toBe(1)
      await page.keyboard.press("ArrowRight")
      await expect.poll(() => scrolled(page)).toBe(2)
      await expect(current(page)).toHaveAccessibleName("Screen 3, System")

      // From an icon, the keys take focus along to the screen they show.
      await icon(page, "Settings").focus()
      await page.keyboard.press("ArrowLeft")
      await expect(pages.nth(1)).toBeFocused()
      // WebKit's Tab passes over links, so the next stop is only checked in the others.
      if (browserName !== "webkit") {
        await page.keyboard.press("Tab")
        await expect(pages.nth(1).locator("a").first()).toBeFocused()
      }
      await fits(page)
    })

    test("reduced motion jumps between screens", async ({ page, errors }) => {
      void errors
      for (const by of ["system", "site"]) {
        await page.emulateMedia({ reducedMotion: by === "system" ? "reduce" : "no-preference" })
        await start(page)
        if (by === "site") await page.evaluate(() => localStorage.setItem("rejectos:v1:motion", "reduce"))
        if (by === "site") await start(page)
        // Read in the same turn as the click: a slide would still be on its way.
        const at = await dots(page).nth(2).evaluate((dot: HTMLElement) => {
          dot.click()
          const pager = document.querySelector(".pager")!
          return pager.scrollLeft / pager.clientWidth
        })
        expect(at, by).toBeCloseTo(2, 1)
      }
    })

    test("an app opens full screen and is left by Home, the home bar and Back", async ({ page, errors }) => {
      void errors
      await start(page)
      await dots(page).nth(1).click()
      await expect.poll(() => scrolled(page)).toBe(1)
      await icon(page, "Games").click()
      await expect(page).toHaveURL(/\/games$/)
      const games = win(page, "/games")
      await expect(games).toBeVisible()
      expect((await box(games)).width).toBe(use.viewport.width)
      await expect(page.getByRole("contentinfo", { name: "Status bar" })).toBeVisible()
      await expect(page.getByRole("navigation", { name: "Dock" })).toBeHidden()
      await expect(page.locator(".pager")).toBeHidden()
      await fits(page)

      await games.getByRole("button", { name: "Home" }).click()
      await expect(page).toHaveURL(/\/$/)
      await expect(games).toBeHidden()
      // Back where it was: the same screen, on the icon that was used.
      await expect(icon(page, "Games")).toBeFocused()
      expect(await scrolled(page)).toBe(1)

      await page.goBack()
      await expect(page).toHaveURL(/\/games$/)
      await expect(win(page, "/games")).toBeVisible()
      await homeBar(page).click()
      await expect(page).toHaveURL(/\/$/)
      await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()

      await page.getByRole("navigation", { name: "Dock" }).getByRole("link", { name: "About" }).click()
      await expect(win(page, "/about")).toBeVisible()
      await page.goBack()
      await expect(page).toHaveURL(/\/$/)
      await expect(win(page, "/about")).toBeHidden()
    })

    test("the status bar opens its panels below itself, and Search opens the launcher", async ({ page, errors }) => {
      void errors
      await start(page)
      const bar = page.getByRole("contentinfo", { name: "Status bar" })
      await expect(bar.getByRole("button", { name: /calendar/ })).toContainText(/\d:\d\d/)
      // Left to right on screen is also the order Tab takes.
      const order = await bar.getByRole("button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().x))
      expect(order).toEqual([...order].sort((a, b) => a - b))
      for (const name of [/^Notifications/, /^Network/, /volume|sounds/i, /calendar/]) {
        await bar.getByRole("button", { name }).click()
        const panel = page.locator(".flyout")
        await expect(panel).toBeVisible()
        for (const button of await panel.getByRole("button").all()) expect((await box(button)).height).toBeGreaterThanOrEqual(44)
        const at = await box(panel)
        expect(at.y).toBeGreaterThanOrEqual(44)
        expect(at.x).toBeGreaterThanOrEqual(0)
        expect(at.x + at.width).toBeLessThanOrEqual(use.viewport.width)
        await page.keyboard.press("Escape")
        await expect(panel).toBeHidden()
      }
      await page.getByRole("button", { name: "Search", exact: true }).click()
      await expect(page.getByRole("combobox")).toBeFocused()
      await page.getByRole("combobox").fill("resume")
      await page.keyboard.press("Enter")
      await expect(win(page, "/resume")).toBeVisible()
    })

    test("a notice never covers the app bar", async ({ page, errors }) => {
      void errors
      await page.addInitScript(() => localStorage.removeItem("rejectos:v1:welcomed"))
      await start(page, "/about")
      const notice = page.locator(".toast")
      await expect(notice).toBeVisible()
      const bar = await box(win(page, "/about").locator(".win-bar"))
      expect((await box(notice)).y).toBeGreaterThanOrEqual(bar.y + bar.height)
    })

    test("touch targets are at least 44 pixels", async ({ page, errors }) => {
      void errors
      const measure = async (targets: Locator) => {
        for (const target of await targets.all()) {
          if (!(await target.isVisible())) continue
          const { width, height } = await box(target)
          expect(Math.min(width, height), await target.evaluate((el) => el.outerHTML.slice(0, 120))).toBeGreaterThanOrEqual(44)
        }
      }
      await start(page)
      await measure(page.locator(".status button, .dots button, .home-search, .dock a, .home-page[data-current] .icon"))
      await start(page, "/about")
      await measure(page.locator(".win[data-focused] .win-bar button, .go-home button"))
    })

    test("no screen or app scrolls sideways", async ({ page, errors }) => {
      void errors
      test.slow()
      await start(page)
      for (let i = 0; i < 3; i++) {
        await dots(page).nth(i).click()
        await expect.poll(() => scrolled(page)).toBe(i)
        expect(await page.locator(".home-page").nth(i).evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
        await fits(page)
      }
      for (const path of ["/about", "/projects", "/resume", "/contact", "/skills", "/files", "/settings", "/terminal", "/browser", "/tasks", "/notes", "/games/sudoku"]) {
        await start(page, path)
        await expect(win(page, path).locator(".app-loading")).toHaveCount(0)
        expect(await win(page, path).locator(".win-body").evaluate((el) => el.scrollWidth - el.clientWidth), path).toBeLessThanOrEqual(0)
        await fits(page, path)
      }
    })

    for (const theme of ["light", "dark"] as const) {
      test(`axe finds nothing on the home screens or in an app, ${theme}`, async ({ page, errors }) => {
        void errors
        test.slow()
        await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" })
        await start(page)
        await check(page, `${name} home, ${theme}`)
        await dots(page).nth(1).click()
        await check(page, `${name} second screen, ${theme}`)
        await start(page, "/projects")
        await check(page, `${name} app, ${theme}`)
        if (use === phone) return
        await split(page, "Projects", "resume")
        await check(page, `${name} split, ${theme}`)
      })
    }
  })
}

for (const [name, use] of [["768", tablet], ["1024", wideTablet]] as const) {
  test.describe(`two apps side by side at ${name}`, () => {
    test.use(use)
    test.skip(({ browserName }) => use === wideTablet && browserName === "firefox", NO_COARSE)

    const widthOf = async (page: Page, href: string) => (await box(win(page, href))).width / use.viewport.width

    test("opens from the app bar and the divider works with keys, taps and dragging", async ({ page, errors }) => {
      void errors
      await start(page)
      await icon(page, "Projects").click()
      await expect(win(page, "/projects")).toBeVisible()
      await split(page, "Projects", "resume")
      await expect(page).toHaveURL(/\/resume$/)
      const left = win(page, "/projects")
      const right = win(page, "/resume")
      await expect(left).toHaveAttribute("data-pane", "a")
      await expect(right).toHaveAttribute("data-pane", "b")
      expect((await box(left)).x).toBeLessThan((await box(right)).x)

      const bar = divider(page)
      for (const [key, share] of [[null, 1 / 2], ["ArrowRight", 2 / 3], ["ArrowRight", 2 / 3], ["ArrowLeft", 1 / 2], ["Home", 1 / 3], ["End", 2 / 3], ["Enter", 1 / 3]] as const) {
        if (key) await bar.press(key)
        await expect(bar).toHaveAttribute("aria-valuenow", String(Math.round(share * 100)))
        expect(await widthOf(page, "/projects")).toBeCloseTo(share, 1)
      }
      // A tap steps on; a drag settles on the nearest stop.
      await bar.click()
      await expect(bar).toHaveAttribute("aria-valuenow", "50")
      for (const [to, share] of [[0.7, "67"], [0.31, "33"], [0.36, "33"]] as const) {
        const at = await box(bar)
        await page.mouse.move(at.x + at.width / 2, at.y + 200)
        await page.mouse.down()
        await page.mouse.move(use.viewport.width * to, at.y + 200, { steps: 5 })
        await page.mouse.up()
        await expect(bar).toHaveAttribute("aria-valuenow", share)
        await expect.poll(() => widthOf(page, "/projects")).toBeCloseTo(Number(share) / 100, 1)
      }
      // The finger's target reaches past the 16 pixels that are drawn.
      const at = await box(bar)
      for (const dx of [-21, 21]) {
        expect(await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.getAttribute("role"), [at.x + at.width / 2 + dx, at.y + 200])).toBe("separator")
      }

      // Left pane, divider, right pane, in that order, from the keyboard too.
      const order = await page.locator("#main").evaluate((main) =>
        [...main.querySelectorAll<HTMLElement>(".win[data-pane], .divider")].map((el) => el.dataset.pane ?? "divider"),
      )
      expect(order).toEqual(["a", "divider", "b"])
      await bar.focus()
      await page.keyboard.press("Tab")
      expect(await right.evaluate((el) => el.contains(document.activeElement))).toBe(true)
    })

    test("each side keeps to itself, goes full screen or closes", async ({ page, errors }) => {
      void errors
      await start(page)
      await icon(page, "Resume").click()
      await expect(win(page, "/resume")).toBeVisible()
      await homeBar(page).click()
      await icon(page, "Projects").click()
      await expect(win(page, "/projects")).toBeVisible()
      // An app already open, and earlier in the page, still lands on the right.
      await split(page, "Projects", "resume")
      await expect(win(page, "/resume")).toHaveAttribute("data-pane", "b")
      expect(await page.locator(".win[data-pane]").evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.pane))).toEqual(["a", "b"])

      // A link inside one side changes that side only.
      await win(page, "/projects").getByRole("link", { name: "VulnRadar", exact: true }).first().click()
      await expect(win(page, "/projects/vulnradar")).toHaveAttribute("data-pane", "a")
      await expect(win(page, "/resume")).toHaveAttribute("data-pane", "b")
      await expect(page.locator(".win[data-pane]")).toHaveCount(2)
      // Back steps through that side and the split stays.
      await page.goBack()
      await expect(page).toHaveURL(/\/projects$/)
      await expect(win(page, "/projects")).toHaveAttribute("data-pane", "a")
      await expect(win(page, "/resume")).toHaveAttribute("data-pane", "b")

      await page.getByRole("button", { name: "Show Resume full screen" }).click()
      await expect(page.locator(".win[data-pane]")).toHaveCount(0)
      await expect(divider(page)).toHaveCount(0)
      expect(await widthOf(page, "/resume")).toBe(1)

      await split(page, "Resume", "about")
      await page.getByRole("button", { name: "Close Resume" }).click()
      await expect(win(page, "/resume")).toHaveCount(0)
      await expect(page).toHaveURL(/\/about$/)
      expect(await widthOf(page, "/about")).toBe(1)

      await split(page, "About", "contact")
      await page.getByRole("button", { name: "Close Contact" }).click()
      await expect(page).toHaveURL(/\/about$/)
      await expect(win(page, "/about")).toBeVisible()

      await split(page, "About", "contact")
      await homeBar(page).click()
      await expect(page).toHaveURL(/\/$/)
      await expect(page.locator(".win:visible")).toHaveCount(1) // only the unseen Home window
      await expect(page.getByRole("navigation", { name: "Dock" })).toBeVisible()
    })

    test("choosing the music player as the second app does not restart it", async ({ page, errors }) => {
      void errors
      await page.route("https://open.spotify.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><p>player</p>" }))
      await start(page, "/music")
      const frame = page.locator("iframe.player-frame")
      await expect(frame).toBeVisible()
      await frame.evaluate((el) => (el.dataset.same = "yes"))
      await homeBar(page).click()
      await icon(page, "Projects").click()
      await expect(win(page, "/projects")).toBeVisible()
      await split(page, "Projects", "music")
      // It is already in the page ahead of Projects, so it takes the left side and stays put.
      await expect(win(page, "/music")).toHaveAttribute("data-pane", "a")
      await expect(win(page, "/projects")).toHaveAttribute("data-pane", "b")
      await expect(frame).toHaveAttribute("data-same", "yes")

      // A new app taking one side leaves the other side where it was.
      const projects = win(page, "/projects").locator(".win-body")
      await projects.evaluate((el) => el.scrollTo(0, 200))
      await page.keyboard.press("Control+k")
      await page.getByRole("combobox", { name: "Search apps and pages" }).fill("about")
      await page.keyboard.press("Enter")
      await expect(win(page, "/about")).toHaveAttribute("data-pane", "a")
      await expect.poll(() => projects.evaluate((el) => el.scrollTop)).toBe(200)
    })

    test("a link that swaps the left side moves no other window", async ({ page, errors }) => {
      void errors
      await page.route("https://open.spotify.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><p>player</p>" }))
      await start(page, "/resume")
      for (const [name, screen] of [["Music", 1], ["Hire", 0]] as const) {
        await homeBar(page).click()
        await turnTo(page, screen)
        await icon(page, name).click()
        await expect(win(page, `/${name.toLowerCase()}`)).toBeVisible()
      }
      await split(page, "Hire", "contact")
      await page.locator("#main").evaluate((main) => {
        const moved: string[] = []
        ;(window as unknown as { moved: string[] }).moved = moved
        new MutationObserver((all) => {
          for (const m of all) for (const n of m.removedNodes) if (n instanceof HTMLElement && n.matches(".win")) moved.push(n.getAttribute("aria-label") ?? n.dataset.app ?? "window")
        }).observe(main, { childList: true })
      })
      // The resume sits earlier in the page than the app it replaces on the left.
      await win(page, "/hire").getByRole("link", { name: "Read the resume" }).click()
      await expect(win(page, "/resume")).toHaveAttribute("data-pane", "a")
      await expect(win(page, "/contact")).toHaveAttribute("data-pane", "b")
      expect(await page.evaluate(() => (window as unknown as { moved: string[] }).moved)).toEqual([])
    })

    test("a dismissed search leaves one app", async ({ page, errors }) => {
      void errors
      await start(page, "/about")
      await page.getByRole("button", { name: "Open another app beside About" }).click()
      await expect(page.getByRole("combobox")).toBeFocused()
      await page.keyboard.press("Escape")
      await expect(page.getByRole("combobox")).toBeHidden()
      await homeBar(page).click()
      await icon(page, "Projects").click()
      await expect(win(page, "/projects")).toBeVisible()
      await expect(page.locator(".win[data-pane]")).toHaveCount(0)
    })

    test("app contents fit a third of the screen", async ({ page, errors }) => {
      void errors
      test.slow()
      for (const path of ["/settings", "/files", "/terminal", "/browser", "/tasks", "/notes", "/resume", "/projects", "/calculator", "/paint", "/games/sudoku", "/skills"]) {
        await start(page, path)
        const title = await win(page, path).getAttribute("aria-label")
        await split(page, title!, path === "/about" ? "contact" : "about")
        await divider(page).press("Home")
        await expect(win(page, path).locator(".app-loading")).toHaveCount(0)
        const over = await win(page, path).locator(".win-body").evaluate((el) => el.scrollWidth - el.clientWidth)
        expect(over, path).toBeLessThanOrEqual(0)
        const bar = win(page, path).locator(".win-bar")
        expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth), `${path} bar`).toBeLessThanOrEqual(0)
        await fits(page, path)
      }
    })
  })
}

test.describe("resize and rotation", () => {
  test("the open app stays through every shell", async ({ page, errors }) => {
    void errors
    await page.setViewportSize(phone.viewport)
    await start(page)
    await icon(page, "About").click()
    const about = win(page, "/about")
    await expect(about).toBeVisible()
    await about.locator(".win-body").evaluate((el) => (el.dataset.same = "yes"))
    for (const [width, height, expected] of [[812, 375, "tablet"], [768, 1024, "tablet"], [1280, 800, "desktop"], [375, 812, "phone"], [1280, 800, "desktop"]] as const) {
      await page.setViewportSize({ width, height })
      await expect.poll(() => shell(page)).toBe(expected)
      await expect(about).toBeVisible()
      await expect(page).toHaveURL(/\/about$/)
      await expect(about.locator(".win-body")).toHaveAttribute("data-same", "yes")
      await fits(page, `${width} by ${height}`)
    }
  })

  test("a change of shell leaves the windows where they are in the page", async ({ page, errors }) => {
    void errors
    let loads = 0
    await page.route("https://open.spotify.com/**", (route) => {
      loads++
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><p>player</p>" })
    })
    await page.setViewportSize(mouse.viewport)
    await start(page, "/music")
    await expect(page.frameLocator("iframe.player-frame").locator("p")).toHaveText("player")
    for (const size of [phone.viewport, mouse.viewport, tablet.viewport, mouse.viewport]) {
      await page.setViewportSize(size)
      await expect(page.getByRole("contentinfo", { name: size === mouse.viewport ? "Taskbar" : "Status bar" })).toBeVisible()
    }
    // A frame that is moved in the page loads again.
    await page.waitForTimeout(500)
    expect(loads).toBe(1)
  })

  test.describe("on a tablet", () => {
    test.use(wideTablet)
    test.skip(({ browserName }) => browserName === "firefox", NO_COARSE)

    test("a split survives turning the screen, and a phone shows the side in front", async ({ page, errors }) => {
      void errors
      await start(page, "/projects")
      await split(page, "Projects", "resume")
      await page.setViewportSize({ width: 768, height: 1024 })
      await expect(page.locator(".win[data-pane]")).toHaveCount(2)
      await fits(page)
      await page.setViewportSize({ width: 844, height: 390 })
      await expect.poll(() => shell(page)).toBe("phone")
      await expect(page.locator(".win[data-pane]")).toHaveCount(0)
      await expect(win(page, "/resume")).toBeVisible()
      await expect(win(page, "/projects")).toBeHidden()
      await page.setViewportSize({ width: 1024, height: 768 })
      await expect(page.locator(".win[data-pane]")).toHaveCount(2)
    })
  })
})

test.describe("a phone without JavaScript", () => {
  test.use({ ...phone, javaScriptEnabled: false })

  test("reads the whole Home page and reaches every app", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Liam Henry")
    await expect(page.getByRole("heading", { name: "Featured projects" })).toBeVisible()
    await expect(page.getByRole("link", { name: "WSLATL LLC" })).toBeVisible()
    await fits(page)
    const about = icon(page, "About")
    await expect(about).toHaveAttribute("href", "/about")
    // The home screen is drawn lazily, so a click that waits for a hit test can lose the race on a busy machine;
    // the link itself is what this test is about.
    await about.dispatchEvent("click")
    await expect(page).toHaveURL(/\/about$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("About")
  })
})
