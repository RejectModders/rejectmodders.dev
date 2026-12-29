// What search engines and chat previews are told: read from the server's own
// responses, so nothing here depends on scripts running.
import { projects } from "../../content/projects"
import { jsonLdText } from "../../lib/jsonld"
import addresses from "../../lib/moved.json"
import { routes } from "../../lib/registry"
import { expect, test } from "./helpers"
import type { APIRequestContext } from "@playwright/test"

const SITE = "https://rejectmodders.dev"
const local = (url: string) => url.replace(SITE, "") || "/"

const decode = (text: string) => text.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
const meta = (html: string, key: string) => {
  const found = html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))
  return found ? decode(found[1]) : undefined
}
const jsonLd = (html: string) =>
  [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => {
    const data = JSON.parse(m[1])
    expect(data["@context"]).toBe("https://schema.org")
    return data["@graph"] as Record<string, unknown>[]
  })
const types = (html: string) => jsonLd(html).map((n) => n["@type"])

async function sitemap(request: APIRequestContext) {
  const xml = await (await request.get("/sitemap.xml")).text()
  return [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)].map((m) => ({ url: m[1], lastmod: m[2] }))
}

/** Width and height from a PNG's first chunk. */
const pngSize = (png: Buffer) => {
  expect(png.subarray(1, 4).toString()).toBe("PNG")
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}

test("the sitemap lists every public page with the date its content changed", async ({ request }) => {
  const entries = await sitemap(request)
  const listed = entries.map((e) => local(e.url))
  for (const r of routes.filter((r) => r.index)) expect(listed).toContain(r.href)
  for (const r of routes.filter((r) => !r.index)) expect(listed).not.toContain(r.href)
  expect(listed.filter((path) => path.startsWith("/admin"))).toEqual([])
  for (const r of routes.filter((r) => r.index && r.href !== "/photos")) {
    expect(entries.find((e) => local(e.url) === r.href)!.lastmod, r.href).toBe(r.updated)
  }
})

test("every listed page has its own title, description, canonical, card and valid structured data", async ({ request }) => {
  const titles = new Map<string, string>()
  const descriptions = new Map<string, string>()
  const cards = new Set<string>()
  // Photo albums come and go while other specs upload; the admin spec checks them.
  for (const { url } of (await sitemap(request)).filter((e) => !e.url.includes("/photos/"))) {
    const path = local(url)
    const response = await request.get(path)
    expect(response.status(), path).toBe(200)
    const html = await response.text()
    const title = decode(html.match(/<title>([^<]+)<\/title>/)![1])
    const description = meta(html, "description")!
    expect(titles.get(title), `${path} repeats the title "${title}"`).toBeUndefined()
    expect(descriptions.get(description), `${path} repeats a description`).toBeUndefined()
    titles.set(title, path)
    descriptions.set(description, path)
    expect(html, path).toContain(`<link rel="canonical" href="${url}"`)
    for (const language of ["en", "x-default"]) expect(html, path).toContain(`<link rel="alternate" hrefLang="${language}" href="${url}"`)
    expect(html.match(/<h1[\s>]/g)?.length, `${path} h1 count`).toBe(1)
    expect(meta(html, "robots") ?? "", path).not.toContain("noindex")
    expect(meta(html, "og:title"), path).toBe(title)
    expect(meta(html, "og:image:width"), path).toBe("1200")
    expect(meta(html, "twitter:card"), path).toBe("summary_large_image")
    expect(meta(html, "twitter:image"), path).toBe(meta(html, "og:image"))
    cards.add(meta(html, "og:image")!)
    const found = jsonLd(html)
    if (path.split("/").length > 2) expect(types(html), path).toContain("BreadcrumbList")
    for (const node of found) expect(node["@type"], path).toBeTruthy()
  }
  for (const card of cards) {
    const response = await request.get(local(card))
    expect(response.status(), card).toBe(200)
    expect(response.headers()["content-type"], card).toBe("image/png")
    const png = await response.body()
    expect(pngSize(png), card).toEqual([1200, 630])
    expect(png.length, `${card} bytes`).toBeLessThan(300_000)
  }
})

test("pages that are not listed are kept out of search results, with unique titles", async ({ request }) => {
  const titles = new Set<string>()
  for (const r of routes) {
    const html = await (await request.get(r.href)).text()
    const title = html.match(/<title>([^<]+)<\/title>/)![1]
    expect(titles.has(title), `${r.href} repeats ${title}`).toBe(false)
    titles.add(title)
    if (!r.index) expect(meta(html, "robots"), r.href).toContain("noindex")
  }
})

test("the home page describes Liam Henry, and software and ventures describe themselves", async ({ request }) => {
  const home = await (await request.get("/")).text()
  expect(types(home)).toEqual(expect.arrayContaining(["WebSite", "ProfilePage", "Person", "Organization"]))
  const person = jsonLd(home).find((n) => n["@type"] === "Person")!
  expect(person).toMatchObject({ name: "Liam Henry", alternateName: "RejectModders" })
  expect(jsonLd(home).find((n) => n["@type"] === "ProfilePage")!.mainEntity).toEqual({ "@id": person["@id"] })

  const app = jsonLd(await (await request.get("/projects/vulnradar")).text())
  expect(app.find((n) => n["@type"] === "SoftwareApplication")).toMatchObject({ name: "VulnRadar", url: "https://vulnradar.dev" })
  expect(app.find((n) => n["@type"] === "BreadcrumbList")!.itemListElement).toHaveLength(3)
  expect(types(await (await request.get("/ventures/wslatl")).text())).toContain("Organization")
})

test("structured data cannot close its own script element", () => {
  const text = jsonLdText([{ "@type": "Thing", name: "</script><script>alert(1)</script>" }])
  expect(text).not.toContain("<")
  expect(JSON.parse(text)["@graph"][0].name).toBe("</script><script>alert(1)</script>")
})

test("old addresses redirect for good or answer 410", async ({ request }) => {
  for (const [from, to] of addresses.moved) {
    const response = await request.get(from, { maxRedirects: 0 })
    expect(response.status(), from).toBe(308)
    expect(response.headers().location, from).toBe(to)
    expect((await request.get(to)).status(), to).toBe(200)
  }
  for (const source of addresses.gone) {
    const path = source.replace(":path*", "old/file")
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBe(410)
  }
})

test("robots, security.txt, the manifest and the icons are in order", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text()
  expect(robots).toContain("Disallow: /admin")
  expect(robots).toContain("Disallow: /api/")
  expect(robots).toContain(`Sitemap: ${SITE}/sitemap.xml`)

  const security = await (await request.get("/.well-known/security.txt")).text()
  const expires = new Date(security.match(/^Expires: (.+)$/m)![1].trim())
  // Fails a month ahead, so the date is renewed before it lapses.
  expect(expires.getTime()).toBeGreaterThan(Date.now() + 30 * 86_400_000)

  const manifest = await (await request.get("/manifest.webmanifest")).json()
  const icons: { src: string; sizes: string }[] = manifest.icons
  for (const icon of icons) {
    const png = await (await request.get(icon.src)).body()
    expect(pngSize(png).join("x"), icon.src).toBe(icon.sizes)
  }
  for (const path of ["/favicon.ico", "/icon.svg", "/favicon-32.png", "/apple-touch-icon.png"]) {
    expect((await request.get(path)).status(), path).toBe(200)
  }
  const missing = await request.get("/og/nothing.png")
  expect(missing.status()).toBe(404)
})

test("llms.txt names the site and links only to pages that open", async ({ request }) => {
  const response = await request.get("/llms.txt")
  expect(response.status()).toBe(200)
  expect(response.headers()["content-type"]).toBe("text/plain; charset=utf-8")
  const text = await response.text()
  expect(text).toMatch(/^# Liam Henry \(RejectModders\)\n\n> \S/)
  expect(text).toContain("- [VulnRadar](https://vulnradar.dev): ")
  expect(text).not.toMatch(/undefined|\[object|Amanda|littlerahbit|\/admin/)
  const own = [...new Set(text.match(/https:\/\/rejectmodders\.dev[^\s)]*/g))]
  const paths = own.map(local)
  for (const r of routes.filter((r) => !r.parent)) expect(paths.includes(r.href), r.href).toBe(r.index)
  // The site made for someone else is left to its own page.
  for (const p of projects) expect(paths.includes(`/projects/${p.slug}`), p.slug).toBe(p.slug !== "littlerahbit")
  for (const url of own) expect((await request.get(local(url), { maxRedirects: 0 })).status(), url).toBe(200)
  expect(await (await request.get("/system")).text()).toContain('href="/llms.txt"')
})

test("no page shows an address that a proxy's email obfuscation would rewrite", async ({ page, request }) => {
  for (const { url } of await sitemap(request)) {
    const path = new URL(url).pathname
    const html = await (await request.get(path)).text()
    // Parsed, never run. Cloudflare leaves marked parts, scripts and attributes alone, except where a link points.
    const found = await page.evaluate((source) => {
      const doc = new DOMParser().parseFromString(source, "text/html")
      const comments = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT)
      const starts: Node[] = []
      while (comments.nextNode()) if (comments.currentNode.textContent === "email_off") starts.push(comments.currentNode)
      for (const start of starts) {
        while (start.nextSibling && start.nextSibling.textContent !== "/email_off") start.nextSibling.remove()
      }
      doc.querySelectorAll("script, noscript, textarea").forEach((el) => el.remove())
      const words: string[] = []
      const text = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
      while (text.nextNode()) words.push(...(text.currentNode.textContent?.match(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi) ?? []))
      return [...words, ...[...doc.querySelectorAll('a[href^="mailto:"]')].map((a) => a.getAttribute("href")!)]
    }, html)
    expect(found, path).toEqual([])
  }
})
