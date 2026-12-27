import { routes } from "../../lib/registry"
import { expect, live, test, win } from "./helpers"

const nonceOf = (policy: string) => /script-src [^;]*'nonce-([^']+)'/.exec(policy)?.[1]

test("every page view gets its own nonce, and every script that runs carries it", async ({ request }) => {
  for (const path of ["/", "/security", "/terminal", "/projects/vulnradar", "/photos", "/no/such/file", "/admin", "/admin/typo", "/api", "/api/nothing", "/media", "/media/x/y", "/_next/x"]) {
    const seen = new Set<string>()
    for (let view = 0; view < 2; view++) {
      // A visitor's own headers must not choose the nonce.
      const res = await request.get(path, { headers: { "x-nonce": "mine", "content-security-policy": "script-src 'nonce-mine'" } })
      const policies = res.headersArray().filter((h) => h.name.toLowerCase() === "content-security-policy")
      expect(policies, path).toHaveLength(1)
      expect(/script-src [^;]*/.exec(policies[0].value)?.[0], path).not.toContain("unsafe-inline")
      const nonce = nonceOf(policies[0].value)
      expect(nonce, path).toMatch(/^[0-9a-f-]{36}$/)
      seen.add(nonce!)
      const scripts = [...(await res.text()).matchAll(/<script\b([^>]*)>/gi)].map((m) => m[1]).filter((attributes) => !attributes.includes("application/ld+json"))
      expect(scripts.length, path).toBeGreaterThan(3)
      for (const attributes of scripts) expect(attributes, path).toContain(`nonce="${nonce}"`)
    }
    expect(seen.size, path).toBe(2)
  }
})

test("anything that is not a page allows no inline script at all", async ({ request }) => {
  for (const path of ["/api/status", "/robots.txt", "/admin/session"]) {
    const policy = (await request.get(path)).headers()["content-security-policy"]
    expect(/script-src ([^;]*)/.exec(policy)?.[1], path).toMatch(/^'self'( 'nonce-[0-9a-f-]{36}')?$/)
  }
})

test("injected code does not run", async ({ page }) => {
  await page.goto("/about")
  await live(page)
  const ran = await page.evaluate(async () => {
    const w = window as unknown as { injected?: string }
    const script = document.createElement("script")
    script.textContent = "window.injected = 'script'"
    document.body.append(script)
    const holder = document.createElement("div")
    holder.innerHTML = `<img src="data:," onerror="window.injected = 'handler'">`
    document.body.append(holder)
    await new Promise((done) => setTimeout(done, 300))
    return w.injected
  })
  expect(ran).toBeUndefined()
})

test("no page needs an inline style", async ({ page, request }) => {
  const pages = [...routes.map((r) => r.href), "/browser?q=linux", "/no/such/file", "/admin"]
  for (const path of pages) {
    const res = await request.get(path)
    expect(res.status(), path).toBe(path === "/no/such/file" ? 404 : 200)
    expect(/style-src ([^;]*)/.exec(res.headers()["content-security-policy"])?.[1], path).toBe("'self'")
    const styled = await page.evaluate((html) => {
      const all = new DOMParser().parseFromString(html, "text/html").querySelectorAll("[style], style")
      return [...all].map((el) => el.outerHTML.slice(0, 120))
    }, await res.text())
    expect(styled, path).toEqual([])
  }
})

test("injected styles do nothing, the site's own still move windows", async ({ page, browserName }) => {
  await page.goto("/about")
  await live(page)
  const colour = await page.evaluate(() => {
    const holder = document.createElement("div")
    holder.innerHTML = `<style>#marked { color: rgb(1, 2, 3) !important }</style><p id="marked" style="color: rgb(1, 2, 3)">x</p>`
    document.body.append(holder)
    return getComputedStyle(document.getElementById("marked")!).color
  })
  expect(colour, browserName).not.toBe("rgb(1, 2, 3)")
  const about = win(page, "/about")
  const before = (await about.boundingBox())!
  await page.mouse.move(before.x + before.width / 2, before.y + 18)
  await page.mouse.down()
  await page.mouse.move(before.x + before.width / 2 + 60, before.y + 48, { steps: 4 })
  await page.mouse.up()
  await expect.poll(async () => Math.round((await about.boundingBox())!.x - before.x)).toBe(60)
})

test("a preview keeps the sizes and colours a script gave the window", async ({ page, errors }) => {
  void errors
  await page.goto("/games/minesweeper")
  await live(page)
  const grid = win(page, "/games/minesweeper").locator(".g-grid")
  const columns = await grid.evaluate((el) => getComputedStyle(el).getPropertyValue("--cols"))
  expect(Number(columns)).toBeGreaterThan(3)
  await page.locator(".status").getByRole("button", { name: /Minesweeper/ }).hover()
  const copy = page.locator(".preview .g-grid")
  await expect(copy).toHaveCount(1)
  expect(await copy.evaluate((el) => getComputedStyle(el).getPropertyValue("--cols"))).toBe(columns)
})
