import type { Page } from "@playwright/test"
import { expect, live, openIcon, test, win } from "./helpers"

/** Stands in for Wikipedia so no test ever leaves this machine. */
async function stub(page: Page) {
  const requests: string[] = []
  await page.route("https://en.wikipedia.org/**", (route) => {
    const url = new URL(route.request().url())
    requests.push(url.search)
    const query =
      url.searchParams.get("list") === "search"
        ? { search: [{ pageid: 6097297, title: "Linux kernel", snippet: 'The <span class="searchmatch">Linux</span> kernel &amp; friends <img src=x onerror=alert(1)>' }] }
        : { pages: [{ title: "Linux kernel", extract: "A free and open source kernel.\nIt runs on many machines." }] }
    return route.fulfill({ json: { query }, headers: { "access-control-allow-origin": "*" } })
  })
  return requests
}

async function browser(page: Page) {
  await page.goto("/browser")
  await live(page)
  const frame = win(page, "/browser")
  const address = frame.getByRole("textbox", { name: "Address or search" })
  const go = async (text: string) => {
    await address.fill(text)
    await address.press("Enter")
  }
  return { frame, address, go }
}

test("built in pages stay in the window, with history", async ({ page, errors }) => {
  void errors
  const requests = await stub(page)
  await page.goto("/")
  await live(page)
  await openIcon(page, "Browser")
  const frame = win(page, "/browser")
  const address = frame.getByRole("textbox", { name: "Address or search" })
  await expect(address).toBeFocused()
  await expect(address).toHaveValue("rejectos://home")
  await expect(frame.getByRole("button", { name: "Back" })).toBeDisabled()

  await frame.getByRole("link", { name: "Resume", exact: true }).click()
  await expect(address).toHaveValue("rejectos://resume")
  await expect(frame.locator(".paper")).toContainText("WSLATL LLC")
  await expect(page).toHaveURL(/\/browser$/)
  await expect(page.locator(".win")).toHaveCount(2)

  await frame.getByRole("button", { name: "Back" }).click()
  await expect(address).toHaveValue("rejectos://home")
  await frame.getByRole("button", { name: "Forward" }).click()
  await expect(frame.locator(".paper")).toBeVisible()

  await frame.getByRole("button", { name: "History" }).click()
  await expect(frame.getByRole("button", { name: "Resume", exact: true })).toBeVisible()
  expect(requests).toEqual([])

  // A link to another page of the site opens that app.
  await frame.getByRole("textbox", { name: "Address or search" }).fill("/about")
  await address.press("Enter")
  await expect(page).toHaveURL(/\/about$/)
})

test("search shows Wikipedia in the window and the web in a new tab", async ({ page, errors }) => {
  void errors
  const requests = await stub(page)
  const { frame, address, go } = await browser(page)
  await go("linux kernel")
  const results = frame.getByRole("list", { name: "Search results" })
  await expect(results).toContainText("The Linux kernel & friends")
  await expect(frame.locator(".web-view img")).toHaveCount(0)
  expect(requests).toHaveLength(1)
  expect(requests[0]).toContain("srsearch=linux%20kernel")
  await expect(frame.getByRole("link", { name: /Search the web instead/ })).toHaveAttribute("href", "https://duckduckgo.com/?q=linux%20kernel")
  await expect(frame.getByRole("link", { name: /Search the web instead/ })).toHaveAttribute("target", "_blank")

  await results.getByRole("button", { name: "Linux kernel" }).click()
  await expect(frame.getByText("It runs on many machines.")).toBeVisible()
  await expect(address).toHaveValue("https://en.wikipedia.org/?curid=6097297")
  await expect(frame.getByRole("link", { name: /Read the full article/ })).toHaveAttribute("target", "_blank")
})

test("other sites are never framed", async ({ page, errors }) => {
  void errors
  const { frame, go } = await browser(page)
  await go("example.com/page")
  await expect(frame.getByRole("link", { name: /^Open example\.com/ })).toHaveAttribute("href", "https://example.com/page")
  await expect(page.locator("iframe")).toHaveCount(0)
})

test("a failed search says so", async ({ page }) => {
  await page.route("https://en.wikipedia.org/**", (route) => route.fulfill({ status: 503 }))
  const { frame, go } = await browser(page)
  await go("anything at all")
  await expect(frame.getByRole("alert")).toContainText("Could not reach Wikipedia")
})

test("the resume prints black on white from the browser too", async ({ page, errors }) => {
  void errors
  const { frame, go } = await browser(page)
  await go("resume")
  await expect(frame.locator(".paper")).toBeVisible()
  await page.emulateMedia({ media: "print", colorScheme: "dark" })
  await expect(frame.locator(".web-bar")).toBeHidden()
  await expect(frame.locator(".viewer-bar")).toBeHidden()
  expect(await frame.locator(".paper").evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor])).toEqual(["rgb(0, 0, 0)", "rgb(255, 255, 255)"])
})

test("the policy adds Wikipedia and nothing else", async ({ request }) => {
  const res = await request.get("/browser")
  expect(res.headers()["content-security-policy"]).toContain("connect-src 'self' https://en.wikipedia.org;")
  const html = await res.text()
  expect(html.match(/<h1[\s>]/g)?.length).toBe(1)
  expect(html).toContain("Start page")
})
