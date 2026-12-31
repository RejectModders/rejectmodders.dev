import { expect, focused, historyLength, live, openIcon, test, win } from "./helpers"

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false })

  test("every page still reads and links", async ({ page }) => {
    await page.goto("/projects/vulnradar")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("VulnRadar")
    await page.getByRole("link", { name: "Projects", exact: true }).first().click()
    await expect(page).toHaveURL(/\/projects$/)
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projects")
  })
})

test("a request that claims to be a server action gets a plain 404", async ({ request }) => {
  for (const path of ["/", "/about", "/projects/vulnradar"]) {
    for (const headers of [{ "next-action": "0123456789abcdef0123456789abcdef01234567" }, { "next-action": "" }]) {
      const res = await request.post(path, { headers, data: "[]" })
      expect(res.status(), path).toBe(404)
      expect(await res.text(), path).toBe("")
    }
    const upload = await request.post(path, { multipart: { file: { name: "a.txt", mimeType: "text/plain", buffer: Buffer.from("x") } } })
    expect(upload.status(), path).toBe(404)
    // Reading a page is untouched.
    expect((await request.get(path)).status(), path).toBe(200)
  }
})

test.describe("a URL is a window", () => {
  test("server HTML holds the content with one h1, a title and a canonical", async ({ request }) => {
    for (const [path, h1] of [["/", "Liam Henry"], ["/projects", "Projects"], ["/projects/vulnradar", "VulnRadar"], ["/about", "About"]]) {
      const res = await request.get(path)
      expect(res.status()).toBe(200)
      const html = await res.text()
      expect(html.match(/<h1[\s>]/g)?.length, `${path} h1 count`).toBe(1)
      expect(html).toContain(h1)
      expect(html).toMatch(/<title>[^<]+<\/title>/)
      expect(html).toContain(`<link rel="canonical" href="https://rejectmodders.dev${path === "/" ? "" : path}"`)
    }
  })


  test("opening an app pushes and keeps the first window open", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    const before = await historyLength(page)
    await openIcon(page, "Projects")
    await expect(page).toHaveURL(/\/projects$/)
    await expect(win(page, "/projects")).toBeVisible()
    await expect(win(page, "/")).toBeVisible()
    await expect(focused(page)).toHaveAttribute("data-win", "/projects")
    await expect(page).toHaveTitle("Projects | Liam Henry")
    expect(await historyLength(page)).toBe(before + 1)
  })

  test("focus changes replace the URL and keep scroll", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await openIcon(page, "Projects")
    await expect(win(page, "/projects")).toBeVisible()
    const body = win(page, "/projects").locator(".win-body")
    await body.evaluate((el) => (el.scrollTop = 300))
    const length = await historyLength(page)

    await page.getByRole("navigation", { name: "Open windows" }).getByRole("button", { name: /Home/ }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page).toHaveTitle(/^Liam Henry \(RejectModders\)/)
    await expect(focused(page)).toHaveAttribute("data-win", "/")
    // The page left behind can send its title late.
    await page.evaluate(() => (document.querySelector("title")!.textContent = "Projects | Liam Henry"))
    await expect(page).toHaveTitle(/^Liam Henry \(RejectModders\)/)

    await page.getByRole("navigation", { name: "Open windows" }).getByRole("button", { name: /Projects/ }).click()
    await expect(page).toHaveURL(/\/projects$/)
    expect(await historyLength(page)).toBe(length)
    expect(await body.evaluate((el) => el.scrollTop)).toBe(300)
  })

  test("a link to an open window focuses it instead of loading it again", async ({ page, errors }) => {
    void errors
    await page.goto("/projects")
    await live(page)
    await page.getByRole("link", { name: "VulnRadar", exact: true }).first().click()
    await expect(page).toHaveURL(/\/projects\/vulnradar$/)
    const length = await historyLength(page)
    await openIcon(page, "Projects")
    await expect(page).toHaveURL(/\/projects$/)
    await expect(focused(page)).toHaveAttribute("data-win", "/projects")
    expect(await historyLength(page)).toBe(length)
    await expect(page.locator(".win")).toHaveCount(2)
  })

  test("Back and Forward move focus between windows", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await openIcon(page, "About")
    await expect(page).toHaveURL(/\/about$/)
    await page.goBack()
    await expect(page).toHaveURL(/\/$/)
    await expect(focused(page)).toHaveAttribute("data-win", "/")
    await expect(win(page, "/about")).toBeAttached()
    await page.goForward()
    await expect(page).toHaveURL(/\/about$/)
    await expect(focused(page)).toHaveAttribute("data-win", "/about")
  })

  test("closing a window hands the URL to the next one", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await openIcon(page, "Contact")
    await expect(win(page, "/contact")).toBeVisible()
    await page.getByRole("button", { name: "Close Contact" }).click()
    await expect(win(page, "/contact")).toHaveCount(0)
    await expect(page).toHaveURL(/\/$/)
    await expect(focused(page)).toHaveAttribute("data-win", "/")
    await expect(page.getByRole("status").or(page.locator("[aria-live=polite]"))).toHaveText("Closed Contact")
  })

  test("a refresh restores the other windows minimised behind the URL's window", async ({ page, errors }) => {
    void errors
    await page.goto("/")
    await live(page)
    await openIcon(page, "Resume")
    await expect(win(page, "/resume")).toBeVisible()
    await page.waitForFunction(() => localStorage.getItem("rejectos:v1:layout")?.includes("/resume"))
    await page.reload()
    await live(page)
    await expect(focused(page)).toHaveAttribute("data-win", "/resume")
    const tabs = page.getByRole("navigation", { name: "Open windows" })
    await expect(tabs.getByRole("button", { name: /Home.*minimised/ })).toBeVisible()
    await tabs.getByRole("button", { name: /Home/ }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(win(page, "/")).toBeVisible()
  })

  test("unknown paths open a 404 window inside the shell", async ({ page, request }) => {
    expect((await request.get("/no/such/file")).status()).toBe(404)
    for (const path of ["/projects/not-one", "/ventures/not-one", "/games/not-one", "/files/not/one"]) expect((await request.get(path)).status(), path).toBe(404)
    await page.goto("/no/such/file")
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("No such file")
    await expect(page.locator(".status")).toBeVisible()
  })

  // The router writes the @ of an address another way than the address bar does.
  for (const [how, path] of [["Close", "/no/such/file"], ["Minimise", "/@nobody"]]) {
    test(`${how.toLowerCase()} puts a 404 window away for good`, async ({ page }) => {
      await page.goto(path)
      await live(page)
      await expect(win(page, path).getByRole("heading", { level: 1 })).toHaveText("No such file")
      await win(page, path).getByRole("button", { name: new RegExp(`^${how}`) }).click()
      await expect(page).toHaveURL(/\/$/)
      await expect(page.locator(".win:visible")).toHaveCount(0)

      await page.keyboard.press("Control+k")
      const search = page.getByRole("combobox", { name: "Search apps and pages" })
      await search.fill("Home")
      await search.press("Enter")
      await expect(focused(page)).toHaveAttribute("data-win", "/")
      await expect(win(page, "/").getByRole("heading", { level: 1 })).toContainText("Liam Henry")
      await expect(page.locator(".win:visible")).toHaveCount(1)
    })
  }

  test("removed pages answer 410", async ({ request }) => {
    for (const path of ["/spotify", "/500-test"]) expect((await request.get(path)).status()).toBe(410)
  })
})
