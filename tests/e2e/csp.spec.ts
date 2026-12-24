import { expect, live, test } from "./helpers"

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
