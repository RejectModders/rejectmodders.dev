import type { APIRequestContext, Page } from "@playwright/test"
import { spawnSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { request as http } from "node:http"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import sharp from "sharp"
import { playlist } from "../../content/music"
import { profile } from "../../content/profile"
import { check } from "./axe"
import { expect, live, test, win } from "./helpers"

// Runs against the server started by playwright.config.ts, which made a
// fresh password, secret and gallery folder for this run.
const ORIGIN = process.env.ADMIN_ORIGIN!
const PASSWORD = process.env.TEST_ADMIN_PASSWORD!
const SECRET_TEXT = "home of the owner"

test.describe.configure({ mode: "serial" })

const photo = (color: string, exif = false) => {
  const img = sharp({ create: { width: 320, height: 240, channels: 3, background: color } })
  return (exif ? img.withExif({ IFD0: { Copyright: SECRET_TEXT }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "38/1 37/1 0/1" } }) : img).jpeg().toBuffer()
}

async function signIn(request: APIRequestContext, ip = "198.51.100.200") {
  const res = await request.post("/admin/session", { headers: { origin: ORIGIN, "cf-connecting-ip": ip }, data: { password: PASSWORD } })
  expect(res.status()).toBe(200)
  const set = res.headers()["set-cookie"]
  for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", "Max-Age=3600"]) expect(set).toContain(flag)
  expect(set).toMatch(/^__Host-rjos-admin=/)
  const cookie = set.split(";")[0]
  const html = await (await request.get("/admin", { headers: { cookie } })).text()
  const csrf = /csrf\\?":\\?"([A-Za-z0-9_-]{43})/.exec(html)?.[1]
  expect(csrf).toBeTruthy()
  return { cookie, csrf: csrf!, headers: { cookie, origin: ORIGIN, "x-csrf-token": csrf! } }
}

type Index = { albums: { id: string; slug: string; name: string; photos: { id: string; name: string; caption: string }[] }[] }

/** axe in both themes, at the desktop and the phone width. */
async function checkBothThemes(page: Page, what: string) {
  const view = page.viewportSize()!
  for (const size of [view, { width: 390, height: 844 }]) {
    await page.setViewportSize(size)
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" })
      await check(page, `${what}, ${colorScheme}, ${size.width} wide`)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${what} scrolls sideways`).toBe(true)
    }
  }
  await page.setViewportSize(view)
}

const edit = async (request: APIRequestContext, headers: Record<string, string>, data: object) => {
  const res = await request.post("/admin/gallery", { headers, data })
  const json = (await res.json()) as { index?: Index; error?: string }
  return { status: res.status(), body: json.index ?? { albums: [] }, error: json.error }
}

test("the admin area is hidden: noindex, not in the sitemap, not linked from the desktop", async ({ request }) => {
  const admin = await request.get("/admin")
  expect(admin.status()).toBe(200)
  expect(admin.headers()["x-robots-tag"]).toContain("noindex")
  const html = await admin.text()
  expect(html).toMatch(/<meta name="robots" content="noindex, nofollow/)
  expect(html).toContain('type="password"')
  const sitemap = await (await request.get("/sitemap.xml")).text()
  expect(sitemap).toContain("/photos")
  expect(sitemap).not.toContain("/admin")
  for (const page of ["/", "/settings", "/system"]) expect(await (await request.get(page)).text()).not.toContain('href="/admin"')
  expect(await (await request.get("/photos")).text()).toContain("No photos yet")
})

test("sign in: one answer for every wrong password, growing waits per client, and the owner still gets in", async ({ request }) => {
  const attacker = "203.0.113.50"
  const tryAs = (headers: Record<string, string>, password = "wrong password guess") =>
    request.post("/admin/session", { headers: { origin: ORIGIN, ...headers }, data: { password } })

  expect((await tryAs({ origin: "https://evil.example", "cf-connecting-ip": attacker })).status()).toBe(403)
  for (let i = 0; i < 5; i++) {
    const res = await tryAs({ "cf-connecting-ip": attacker }, i % 2 ? "" : `guess ${i}`)
    expect(res.status()).toBe(401)
    expect(await res.json()).toEqual({ error: "Wrong password." })
    expect(res.headers()["set-cookie"]).toBeUndefined()
  }
  const limited = await tryAs({ "cf-connecting-ip": attacker })
  expect(limited.status()).toBe(429)
  expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0)
  // Extra forwarding headers do not buy a fresh start.
  expect((await tryAs({ "cf-connecting-ip": attacker, "x-forwarded-for": "192.0.2.77", "x-real-ip": "192.0.2.78" })).status()).toBe(429)
  // Even the right password waits while that client is held back.
  expect((await tryAs({ "cf-connecting-ip": attacker }, PASSWORD)).status()).toBe(429)
  // Someone else's failures never lock the owner out.
  await signIn(request, "198.51.100.10")
})

/** Sends a POST by hand, without Content-Length, and leaves the body open unless `end` is given. */
function rawPost(path: string, headers: Record<string, string>, first: string, end?: string) {
  const url = new URL(path, `http://localhost:${process.env.E2E_PORT ?? 3100}`)
  return new Promise<{ status: number; req: ReturnType<typeof http> }>((done, fail) => {
    const req = http(url, { method: "POST", headers: { "transfer-encoding": "chunked", ...headers } }, (res) => {
      res.resume()
      done({ status: res.statusCode!, req })
    })
    req.on("error", fail)
    req.write(first)
    if (end !== undefined) req.end(end)
  })
}

test("slow sign in bodies hold no attempt slot, and a good sign in marks the browser as known", async ({ request }) => {
  // Five senders that never finish their body. Before, four of them blocked sign in for everyone.
  const slow = Array.from({ length: 5 }, (_, i) => rawPost("/admin/session", { origin: ORIGIN, "cf-connecting-ip": `192.0.2.${100 + i}`, "content-type": "application/json" }, '{"password":"'))
  await new Promise((r) => setTimeout(r, 300))
  const res = await request.post("/admin/session", { headers: { origin: ORIGIN, "cf-connecting-ip": "198.51.100.11" }, data: { password: PASSWORD } })
  expect(res.status()).toBe(200)
  const device = res.headersArray().filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value).find((v) => v.startsWith("__Host-rjos-device="))
  for (const flag of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/", `Max-Age=${90 * 24 * 60 * 60}`]) expect(device).toContain(flag)
  // The slow senders are cut off after 5 seconds and count as wrong passwords.
  for (const s of await Promise.all(slow)) expect(s.status).toBe(401)
})

test("CSP reports: any body, however large or slow, gets the same short answer", async ({ request }) => {
  const report = [{ type: "csp-violation", body: { documentURL: `${ORIGIN}/about`, effectiveDirective: "img-src", blockedURL: "https://x.example/a.png" } }]
  expect((await request.post("/api/csp-report", { headers: { "content-type": "application/reports+json" }, data: report })).status()).toBe(204)
  expect((await request.post("/api/csp-report", { data: "not json" })).status()).toBe(204)
  // 1 MB sent without a length is cut off at 8 KB, not read in full.
  const big = await rawPost("/api/csp-report", { "content-type": "application/json" }, "[", "x".repeat(1024 * 1024))
  expect(big.status).toBe(204)
})

test("every change needs the session cookie, the site's origin and the CSRF token", async ({ request, playwright }) => {
  const { cookie, csrf, headers } = await signIn(request)
  const fresh = await playwright.request.newContext({ baseURL: ORIGIN })
  const create = { op: "create-album", name: "Should not exist" }
  expect((await edit(fresh, { origin: ORIGIN, "x-csrf-token": csrf }, create)).status).toBe(401)
  expect((await edit(fresh, { ...headers, cookie: `__Host-rjos-admin=${"1".repeat(13)}.${"a".repeat(24)}.${"b".repeat(43)}` }, create)).status).toBe(401)
  expect((await edit(fresh, { ...headers, origin: "https://evil.example" }, create)).status).toBe(403)
  expect((await edit(fresh, { ...headers, origin: "null" }, create)).status).toBe(403)
  expect((await edit(fresh, { cookie, "x-csrf-token": csrf }, create)).status).toBe(403)
  expect((await edit(fresh, { cookie, origin: ORIGIN }, create)).status).toBe(403)
  expect((await edit(fresh, { ...headers, "x-csrf-token": "x".repeat(43) }, create)).status).toBe(403)
  expect((await edit(fresh, { ...headers, "sec-fetch-site": "cross-site" }, create)).status).toBe(403)
  const ok = await edit(fresh, headers, { op: "create-album", name: "Signed in" })
  expect(ok.status).toBe(200)
  expect(ok.body.albums.map((a) => a.name)).not.toContain("Should not exist")
  await edit(fresh, headers, { op: "delete-album", album: ok.body.albums.find((a) => a.name === "Signed in")!.id })

  const out = await fresh.delete("/admin/session", { headers })
  expect(out.status()).toBe(200)
  expect(out.headers()["set-cookie"]).toContain("Max-Age=0")
  expect((await edit(fresh, headers, create)).status).toBe(401)
  await fresh.dispose()
})

test("uploads lose EXIF and GPS, get random names, and only listed photos are served", async ({ request }) => {
  const { headers } = await signIn(request)
  const created = await edit(request, headers, { op: "create-album", name: "Summer Trip" })
  const album = created.body.albums.find((a) => a.name === "Summer Trip")!
  expect(album.slug).toBe("summer-trip")

  const up = await request.post("/admin/upload", {
    headers,
    multipart: { album: album.id, files: { name: "../../IMG_0001.jpg", mimeType: "image/jpeg", buffer: await photo("#aa4422", true) } },
  })
  expect(up.status()).toBe(200)
  const upload = (await up.json()) as { index: Index; added: number }
  expect(upload.added).toBe(1)
  const added = upload.index.albums.find((a) => a.id === album.id)!.photos[0]
  expect(added.name).toBe("IMG_0001")
  expect(added.id).toMatch(/^[a-f0-9]{32}$/)

  const full = await request.get(`/media/${added.id}.webp`)
  expect(full.status()).toBe(200)
  expect(full.headers()["content-type"]).toBe("image/webp")
  expect(full.headers()["cache-control"]).toBe("public, max-age=31536000, immutable")
  const body = await full.body()
  expect(body.includes(SECRET_TEXT)).toBe(false)
  expect((await sharp(body).metadata()).exif).toBeUndefined()
  expect((await request.get(`/media/${added.id}-t.webp`)).status()).toBe(200)
  for (const path of [`/media/${randomBytes(16).toString("hex")}.webp`, "/media/index.json", "/media/..%2Findex.json", "/media/%2e%2e%2f%2e%2e%2fpackage.json", `/media/${added.id}.png`, `/media/${added.id.toUpperCase()}.webp`]) {
    expect((await request.get(path)).status(), path).toBe(404)
  }

  // SVG and text with a photo's name and type are refused by their bytes.
  const svg = await request.post("/admin/upload", {
    headers,
    multipart: { album: album.id, files: { name: "photo.jpg", mimeType: "image/jpeg", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') } },
  })
  expect(svg.status()).toBe(422)
  expect(JSON.stringify(await svg.json())).toContain("Only JPEG, PNG, WebP and AVIF")
  const many = new FormData()
  many.append("album", album.id)
  const small = await photo("#224488")
  for (let i = 0; i < 13; i++) many.append("files", new Blob([new Uint8Array(small)], { type: "image/jpeg" }), `p${i}.jpg`)
  expect((await request.post("/admin/upload", { headers, multipart: many })).status()).toBe(400)
  expect((await request.post("/admin/upload", { headers: { ...headers, "content-type": "application/json" }, data: "{}" })).status()).toBe(415)
  // A 15 MB file reaches the checks (nothing in front cuts it off); a body over the limit is refused unread.
  const fake = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(15 * 1024 * 1024)])
  const big = await request.post("/admin/upload", { headers, multipart: { album: album.id, files: { name: "big.jpg", mimeType: "image/jpeg", buffer: fake } } })
  expect(big.status()).toBe(422)
  expect(JSON.stringify(await big.json())).toContain("could not be read")
  const huge = await request.post("/admin/upload", { headers, multipart: { album: album.id, files: { name: "huge.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(65 * 1024 * 1024) } } })
  expect(huge.status()).toBe(413)

  // Caption becomes the alt text on a server rendered album page with its own title.
  const second = await request.post("/admin/upload", { headers, multipart: { album: album.id, files: { name: "second.jpg", mimeType: "image/jpeg", buffer: small } } })
  const both = ((await second.json()) as { index: Index }).index.albums.find((a) => a.id === album.id)!.photos
  expect((await edit(request, headers, { op: "edit-photo", album: album.id, photo: added.id, name: "River", caption: "Sunset over the river" })).status).toBe(200)
  const reordered = await edit(request, headers, { op: "order-photos", album: album.id, ids: [both[1].id, both[0].id] })
  expect(reordered.body.albums.find((a) => a.id === album.id)!.photos.map((p) => p.id)).toEqual([both[1].id, both[0].id])
  const page = await (await request.get("/photos/summer-trip")).text()
  expect(page).toContain("<title>Summer Trip | Photos")
  expect(page).toContain('alt="Sunset over the river"')
  expect(await (await request.get("/photos")).text()).toContain("Summer Trip")
  expect((await request.get("/photos/no-such-album")).status()).toBe(404)

  const gone = await edit(request, headers, { op: "delete-photo", album: album.id, photo: both[1].id })
  expect(gone.status).toBe(200)
  expect((await request.get(`/media/${both[1].id}.webp`)).status()).toBe(404)
})

test("the hidden way in, the sign in form, and uploading several photos in the browser", async ({ page, errors }) => {
  void errors
  // axe reads the whole admin page eight times, which takes a while next to other workers.
  test.slow()
  await page.goto("/system")
  await live(page)
  const version = win(page, "/system").getByRole("button", { name: /^\d+\.\d+\.\d+$/ })
  for (let i = 0; i < 7; i++) await version.click()
  await win(page, "/system").getByRole("link", { name: "Administrator" }).click()
  await expect(page).toHaveURL(/\/admin$/)
  await expect(page).toHaveTitle("Administrator | RejectOS")

  await checkBothThemes(page, "admin sign in")
  await page.getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible()
  await page.getByPlaceholder("New album name").fill("Road Trip")
  await page.getByRole("button", { name: "Create album" }).click()
  await expect(page.locator(".admin-status")).toHaveText('Album "Road Trip" created.')
  await page.getByLabel(/Add photos/).setInputFiles([
    { name: "one.jpg", mimeType: "image/jpeg", buffer: await photo("#884422") },
    { name: "two.jpg", mimeType: "image/jpeg", buffer: await photo("#228844") },
  ])
  await page.getByRole("button", { name: "Upload" }).click()
  await expect(page.locator(".admin-status")).toHaveText("2 photos added.")
  await page.getByLabel("Caption, also read out as the alt text").first().fill("A long empty road")
  await page.getByRole("button", { name: "Save", exact: true }).first().click()
  await expect(page.locator(".admin-status")).toHaveText("Photo saved.")
  await checkBothThemes(page, "admin with photos")
  const sitemap = await (await page.request.get("/sitemap.xml")).text()
  expect(sitemap).toMatch(/<loc>https:\/\/rejectmodders\.dev\/photos\/road-trip<\/loc>\s*<lastmod>\d{4}-/)

  await page.goto("/photos/road-trip")
  await live(page)
  const album = win(page, "/photos/road-trip")
  await album.getByRole("link", { name: "A long empty road" }).click()
  const viewer = page.locator("dialog.photo-viewer")
  await expect(viewer).toBeVisible()
  await expect(viewer).toContainText("1 of 2")
  await page.keyboard.press("ArrowRight")
  await expect(viewer).toContainText("2 of 2")
  await check(page, "photo viewer")
  await viewer.getByRole("button", { name: "Slideshow" }).click()
  await expect(viewer.getByRole("button", { name: "Slideshow" })).toHaveAttribute("aria-pressed", "true")
  await viewer.getByRole("button", { name: "Set as wallpaper" }).click()
  await expect(viewer.getByRole("status")).toHaveText("Set as your wallpaper.")
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("rejectos:v1:wallpaper-image") ?? "null"))).toMatch(/^\/media\/[a-f0-9]{32}\.webp$/)
  await page.keyboard.press("Escape")
  await expect(viewer).toBeHidden()
})

const SPOTIFY_ID = "37i9dQZF1DXcBWIGoYBM5M"
const post = (request: APIRequestContext, url: string, headers: Record<string, string>, data: object) => request.post(url, { headers, data })

test("the new admin actions refuse a missing session, another origin, a missing CSRF token and bad input", async ({ request, playwright }) => {
  const { cookie, csrf, headers } = await signIn(request)
  const fresh = await playwright.request.newContext({ baseURL: ORIGIN })
  const actions: [string, object][] = [
    ["/admin/settings", { op: "status", open: true, line: "", now: ["x"] }],
    ["/admin/settings", { op: "announcement", on: false, text: "", href: "" }],
    ["/admin/settings", { op: "playlist", url: `https://open.spotify.com/playlist/${SPOTIFY_ID}`, name: "x" }],
    ["/admin/posts", { op: "create-post", title: "Should not exist", body: "x" }],
    ["/admin/gallery", { op: "set-cover", album: "0".repeat(32), photo: "0".repeat(32) }],
    ["/admin/gallery", { op: "move-photo", album: "0".repeat(32), photo: "0".repeat(32), to: "1".repeat(32) }],
  ]
  for (const [url, data] of actions) {
    const what = `${url} ${JSON.stringify(data).slice(0, 30)}`
    expect((await post(fresh, url, { origin: ORIGIN, "x-csrf-token": csrf }, data)).status(), what).toBe(401)
    expect((await post(fresh, url, { ...headers, origin: "https://evil.example" }, data)).status(), what).toBe(403)
    expect((await post(fresh, url, { cookie, origin: ORIGIN }, data)).status(), what).toBe(403)
    expect((await fresh.post(url, { headers, data: "not json" })).status(), what).toBe(400)
  }
  expect((await fresh.post("/admin/backup", { headers: { origin: ORIGIN }, form: { csrf } })).status()).toBe(401)
  expect((await fresh.post("/admin/backup", { headers: { cookie, origin: ORIGIN }, form: {} })).status()).toBe(403)
  expect((await fresh.post("/admin/backup", { headers: { cookie, origin: "https://evil.example" }, form: { csrf } })).status()).toBe(403)
  expect((await fresh.delete("/admin/session?everywhere", { headers: { origin: ORIGIN, "x-csrf-token": csrf } })).status()).toBe(401)
  expect((await fresh.delete("/admin/session?everywhere", { headers: { ...headers, origin: "https://evil.example" } })).status()).toBe(403)
  expect((await fresh.delete("/admin/session?everywhere", { headers: { cookie, origin: ORIGIN } })).status()).toBe(403)

  const bad: [string, object, string][] = [
    ["/admin/settings", { op: "playlist", url: `https://open.spotify.com/album/${SPOTIFY_ID}`, name: "x" }, "open.spotify.com"],
    ["/admin/settings", { op: "playlist", url: `https://open.spotify.com.evil.example/playlist/${SPOTIFY_ID}`, name: "x" }, "open.spotify.com"],
    ["/admin/settings", { op: "playlist", url: `https://open.spotify.com/playlist/${SPOTIFY_ID}`, name: "" }, "empty"],
    ["/admin/settings", { op: "announcement", on: true, text: "Hi", href: "javascript:alert(1)" }, "https"],
    ["/admin/settings", { op: "announcement", on: true, text: "Hi", href: "http://example.com" }, "https"],
    ["/admin/settings", { op: "announcement", on: true, text: "x".repeat(281), href: "" }, "longer than 280"],
    ["/admin/settings", { op: "status", open: "yes", line: "", now: ["x"] }, "on or off"],
    ["/admin/settings", { op: "status", open: true, line: "x".repeat(121), now: ["x"] }, "longer than 120"],
    ["/admin/settings", { op: "status", open: true, line: "", now: Array(9).fill("x") }, "1 to 8"],
    ["/admin/settings", { op: "theme" }, "Unknown change"],
    ["/admin/posts", { op: "create-post", title: "", body: "x" }, "empty"],
    ["/admin/posts", { op: "create-post", title: "x", body: "x".repeat(20_001) }, "longer than 20000"],
    ["/admin/posts", { op: "publish-post", post: "0".repeat(32), published: true }, "Unknown post"],
    ["/admin/posts", { op: "delete-post", post: "../posts" }, "Unknown post"],
    ["/admin/gallery", { op: "set-cover", album: "0".repeat(32), photo: "0".repeat(32) }, "Unknown album"],
  ]
  for (const [url, data, message] of bad) {
    const res = await post(request, url, headers, data)
    expect([400, 404], JSON.stringify(data).slice(0, 60)).toContain(res.status())
    expect((await res.json()).error, JSON.stringify(data).slice(0, 60)).toContain(message)
  }
  await fresh.dispose()
})

test("status, announcement and playlist reach the pages after a save, and the defaults come back", async ({ request, page, errors }) => {
  void errors
  const { headers } = await signIn(request)
  const set = (data: object) => post(request, "/admin/settings", headers, data)
  // Each page carries its own nonce, so no cache may keep one and hand it to somebody else.
  for (const path of ["/", "/about", "/hire", "/terminal", "/music"]) expect((await request.get(path)).headers()["cache-control"], path).toMatch(/private.*no-store/)
  const before = await (await request.get("/about")).text()

  expect((await set({ op: "status", open: false, line: "Back in January <b>bold</b>", now: ["Writing a book", "Fixing the boiler"] })).status()).toBe(200)
  expect((await set({ op: "playlist", url: `https://open.spotify.com/intl-de/playlist/${SPOTIFY_ID}?si=tracking123`, name: "Late Nights" })).status()).toBe(200)
  const saved = readFileSync(join(process.env.GALLERY_DIR!, "settings.json"), "utf8")
  expect(saved).toContain(SPOTIFY_ID)
  expect(saved).not.toContain("tracking123")

  // The first visit after a save already shows the new text, escaped.
  const home = await (await request.get("/")).text()
  expect(home).toContain("Not looking for work right now")
  expect(home).toContain("Back in January &lt;b&gt;bold&lt;/b&gt;")
  const about = await (await request.get("/about")).text()
  expect(about).toContain("Writing a book")
  expect(about).toContain("My playlist is called Late Nights.")
  expect(about).not.toContain(profile.now[0].slice(0, 30))
  expect(await (await request.get("/hire")).text()).toContain("Not looking for work right now")
  expect(await (await request.get("/terminal")).text()).toContain("Writing a book")
  const music = await (await request.get("/music")).text()
  expect(music).toContain("Late Nights")
  expect(music).toContain(`https://open.spotify.com/embed/playlist/${SPOTIFY_ID}`)

  // Announcement: once per browser session, with its https link.
  expect((await set({ op: "announcement", on: true, text: "New post is up", href: "https://example.com/post" })).status()).toBe(200)
  await page.goto("/about")
  await live(page)
  const toast = page.locator(".toast").filter({ hasText: "New post is up" })
  await expect(toast).toBeVisible({ timeout: 8000 })
  await expect(toast.getByRole("link", { name: /Open/ })).toHaveAttribute("href", "https://example.com/post")
  await page.reload()
  await live(page)
  await page.waitForTimeout(3500)
  await expect(page.locator(".toast").filter({ hasText: "New post is up" })).toHaveCount(0)

  // Back to the defaults: the page reads exactly as before.
  expect((await set({ op: "announcement", on: false, text: "New post is up", href: "" })).status()).toBe(200)
  expect((await set({ op: "status", open: true, line: "", now: profile.now })).status()).toBe(200)
  expect((await set({ op: "playlist", url: playlist.href, name: playlist.name })).status()).toBe(200)
  // Only the window's content is compared: the rest carries each view's own nonce.
  const content = (html: string) => html.slice(html.indexOf("<main"), html.lastIndexOf("</main>"))
  expect(content(before)).toContain(profile.now[0].slice(0, 12))
  expect(content(await (await request.get("/about")).text())).toBe(content(before))
  expect(await (await request.get("/")).text()).toContain(profile.status.label)
})

test("choose an album cover and move a photo to another album", async ({ request }) => {
  const { headers } = await signIn(request)
  await edit(request, headers, { op: "create-album", name: "Covers" })
  const index = (await edit(request, headers, { op: "create-album", name: "Elsewhere" })).body
  const [a, b] = ["Covers", "Elsewhere"].map((name) => index.albums.find((x) => x.name === name)!)
  let photos: Index["albums"][number]["photos"] = []
  for (const color of ["#112233", "#445566"]) {
    const up = await request.post("/admin/upload", { headers, multipart: { album: a.id, files: { name: `c${color.slice(1)}.jpg`, mimeType: "image/jpeg", buffer: await photo(color) } } })
    photos = ((await up.json()) as { index: Index }).index.albums.find((x) => x.id === a.id)!.photos
  }
  expect((await edit(request, headers, { op: "set-cover", album: a.id, photo: photos[1].id })).status).toBe(200)
  expect(await (await request.get("/photos")).text()).toContain(`/media/${photos[1].id}-t.webp`)
  expect(await (await request.get("/photos/covers")).text()).toContain(`/media/${photos[1].id}.webp`)
  expect((await edit(request, headers, { op: "set-cover", album: b.id, photo: photos[0].id })).status).toBe(404)
  expect((await edit(request, headers, { op: "move-photo", album: a.id, photo: photos[1].id, to: a.id })).status).toBe(400)
  const moved = await edit(request, headers, { op: "move-photo", album: a.id, photo: photos[1].id, to: b.id })
  expect(moved.status).toBe(200)
  expect(moved.body.albums.find((x) => x.id === a.id)!.photos.map((p) => p.id)).toEqual([photos[0].id])
  expect(moved.body.albums.find((x) => x.id === b.id)!.photos.map((p) => p.id)).toEqual([photos[1].id])
  expect(await (await request.get("/photos/elsewhere")).text()).toContain(`/media/${photos[1].id}.webp`)
  for (const album of [a, b]) await edit(request, headers, { op: "delete-album", album: album.id })
})

test("writing: drafts stay hidden, published posts get pages, metadata, the sitemap and a desktop icon", async ({ request }) => {
  const { headers } = await signIn(request)
  const run = async (data: object) => {
    const res = await post(request, "/admin/posts", headers, data)
    expect(res.status(), JSON.stringify(data).slice(0, 40)).toBe(200)
    return ((await res.json()) as { posts: { id: string; slug: string; published: string | null }[] }).posts
  }
  const body = "# Why\n\nSee [the docs](https://example.com/docs) or https://example.org/x.\n\n<script>alert(1)</script> [bad](javascript:alert(1))"
  const [draft] = await run({ op: "create-post", title: "First Light", body })
  const hidden = async () => {
    expect((await request.get("/writing")).status()).toBe(404)
    expect((await request.get(`/writing/${draft.slug}`)).status()).toBe(404)
    expect(await (await request.get("/sitemap.xml")).text()).not.toContain("/writing")
    expect(await (await request.get("/")).text()).not.toContain('href="/writing"')
  }
  await hidden()
  await run({ op: "publish-post", post: draft.id, published: true })
  const list = await request.get("/writing")
  expect(list.status()).toBe(200)
  expect(await list.text()).toContain("First Light")
  const page = await (await request.get(`/writing/${draft.slug}`)).text()
  expect(page).toContain("<title>First Light | Writing")
  expect(page).toMatch(/<h2[^>]*>Why<\/h2>/)
  expect(page).toContain('href="https://example.com/docs"')
  expect(page).toContain('href="https://example.org/x"')
  expect(page).toContain("&lt;script&gt;alert(1)&lt;/script&gt;")
  expect(page).not.toContain('href="javascript:')
  expect(page).toContain('"@type":"BlogPosting"')
  expect(page).toContain('og:type" content="article"')
  expect(await (await request.get("/sitemap.xml")).text()).toContain(`/writing/${draft.slug}</loc>`)
  expect(await (await request.get("/")).text()).toContain('href="/writing"')
  await run({ op: "publish-post", post: draft.id, published: false })
  await hidden()
  expect(await run({ op: "delete-post", post: draft.id })).toEqual([])
})

test("writing: Publish puts out what is in the box, saved or not", async ({ page, request, errors }) => {
  void errors
  const { headers } = await signIn(request)
  await page.goto("/admin")
  await page.getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  const writing = page.getByRole("region", { name: "Writing" })
  await writing.getByLabel("Title").fill("Second Light")
  await writing.getByLabel("Text").fill("The first draft.")
  await writing.getByRole("button", { name: "Save draft" }).click()
  await expect(writing.getByRole("status")).toHaveText("Draft saved. Publish it when it is ready.")
  await writing.getByLabel("Text").fill("The final words.")
  await writing.getByRole("button", { name: "Publish" }).click()
  await expect(writing.getByRole("status")).toHaveText("Published.")
  const href = await writing.getByRole("link", { name: "View" }).getAttribute("href")
  expect(await (await request.get(href!)).text()).toContain("The final words.")
  const id = await writing.getByLabel("Post").inputValue()
  expect((await post(request, "/admin/posts", headers, { op: "delete-post", post: id })).status()).toBe(200)
})

test("backup: one tar.gz of the gallery folder that tar can read, nothing from outside it", async ({ request }) => {
  const { cookie, csrf, headers } = await signIn(request)
  const dir = process.env.GALLERY_DIR!
  const album = (await edit(request, headers, { op: "create-album", name: "Backed up" })).body.albums.find((a) => a.name === "Backed up")!
  await request.post("/admin/upload", { headers, multipart: { album: album.id, files: { name: "kept.jpg", mimeType: "image/jpeg", buffer: await photo("#336699") } } })
  await post(request, "/admin/settings", headers, { op: "playlist", url: playlist.href, name: playlist.name })
  writeFileSync(join(dir, ".half-written.tmp"), "x")
  // Anything the site did not write stays out of the download.
  writeFileSync(join(dir, ".env"), "SECRET=x")
  writeFileSync(join(dir, "photos", "notes.txt"), "x")
  let linked = false
  try {
    symlinkSync(resolve("package.json"), join(dir, "outside.json"), "file")
    linked = true
  } catch {
    // Making links needs extra rights on Windows; then only the temporary file rule is checked here.
  }
  const res = await request.post("/admin/backup", { headers: { cookie, origin: ORIGIN }, form: { csrf } })
  expect(res.status()).toBe(200)
  expect(res.headers()["content-type"]).toBe("application/gzip")
  expect(res.headers()["content-disposition"]).toMatch(/^attachment; filename="rejectos-gallery-\d{4}-\d{2}-\d{2}\.tar\.gz"$/)
  expect(res.headers()["cache-control"]).toBe("no-store")
  const file = join(mkdtempSync(join(tmpdir(), "rejectos-backup-")), "backup.tar.gz")
  writeFileSync(file, await res.body())
  // On Windows this is the tar.exe that ships with the system.
  const tar = process.platform === "win32" ? join(process.env.SystemRoot ?? "C:/Windows", "System32", "tar.exe") : "tar"
  const listed = spawnSync(tar, ["-tzf", file], { encoding: "utf8" })
  expect(listed.status, listed.stderr).toBe(0)
  const names = listed.stdout.trim().split(/\r?\n/)
  expect(names, listed.stdout).toContain("gallery/index.json")
  expect(names).toContain("gallery/settings.json")
  expect(names.some((n) => /^gallery\/photos\/[a-f0-9]{32}\.webp$/.test(n))).toBe(true)
  expect(names.every((n) => n.startsWith("gallery/") && !n.includes(".."))).toBe(true)
  expect(names.some((n) => n.endsWith(".tmp") || n.endsWith(".env") || n.endsWith("notes.txt"))).toBe(false)
  if (linked) expect(names).not.toContain("gallery/outside.json")
  for (const stray of [".half-written.tmp", ".env", "photos/notes.txt"]) rmSync(join(dir, stray))
  await edit(request, headers, { op: "delete-album", album: album.id })
  if (linked) rmSync(join(dir, "outside.json"))
})

test("the admin panels work in the browser and fit a phone", async ({ page, errors }) => {
  void errors
  // axe reads the whole admin page eight times, which takes a while next to other workers.
  test.slow()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/admin")
  await page.getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  const status = page.locator("section", { has: page.getByRole("heading", { name: "Status", exact: true }) })
  await expect(status).toBeVisible()
  await status.getByLabel("Status line (optional)").fill("Testing the panel")
  await status.getByRole("button", { name: "Save status" }).click()
  await expect(status.getByRole("status")).toContainText("Status saved")
  await status.getByLabel("Status line (optional)").fill("")
  await status.getByRole("button", { name: "Save status" }).click()
  await expect(status.getByRole("status")).toContainText("Status saved")
  const writing = page.locator("section", { has: page.getByRole("heading", { name: "Writing", exact: true }) })
  await writing.getByLabel("Title").fill("Phone draft")
  await writing.getByLabel("Text", { exact: true }).fill("Written on a phone.")
  await writing.getByRole("button", { name: "Save draft" }).click()
  await expect(writing.getByRole("status")).toContainText("Draft saved")
  await expect(writing.getByRole("button", { name: "Publish" })).toBeVisible()
  page.once("dialog", (d) => d.accept())
  await writing.getByRole("button", { name: "Delete" }).click()
  await expect(writing.getByRole("status")).toHaveText("Post deleted.")
  await checkBothThemes(page, "admin panels")
})

test("security panel: recent attempts without secrets, and sign out everywhere ends every session", async ({ request, playwright }) => {
  await request.post("/admin/session", { headers: { origin: ORIGIN, "cf-connecting-ip": "192.0.2.77" }, data: { password: "a wrong guess here" } })
  const one = await signIn(request, "192.0.2.78")
  const other = await playwright.request.newContext({ baseURL: ORIGIN })
  const two = await signIn(other, "192.0.2.79")
  const html = await (await request.get("/admin", { headers: { cookie: one.cookie } })).text()
  expect(html).toContain("192.0.2.77")
  expect(html).toContain("Wrong password or code")
  expect(html).toContain("192.0.2.79")
  expect(html).not.toContain("a wrong guess here")
  expect(html).not.toContain(PASSWORD)
  const out = await request.delete("/admin/session?everywhere", { headers: one.headers })
  expect(out.status()).toBe(200)
  for (const s of [one, two]) expect((await edit(request, s.headers, { op: "create-album", name: "After sign out" })).status).toBe(401)
  await other.dispose()
})

// No test here sends a right password to /admin/update: that would end the
// test server. The accepted restart is covered in tests/unit/update/admin.spec.ts.
test("restart and update refuses: signed out, another origin, no CSRF token, GET, a wrong password, past the limit, too soon", async ({ request, playwright }) => {
  const { cookie, csrf, headers } = await signIn(request)
  const fresh = await playwright.request.newContext({ baseURL: ORIGIN })
  const restart = (h: Record<string, string>, password = "not the password", ip = "192.0.2.90") =>
    fresh.post("/admin/update", { headers: { "cf-connecting-ip": ip, ...h }, data: { password } })

  expect((await fresh.get("/admin/update", { headers })).status()).toBe(404)
  expect((await restart({ origin: ORIGIN, "x-csrf-token": csrf })).status()).toBe(401)
  expect((await restart({ ...headers, origin: "https://evil.example" })).status()).toBe(403)
  expect((await restart({ ...headers, "sec-fetch-site": "cross-site" })).status()).toBe(403)
  expect((await restart({ cookie, origin: ORIGIN })).status()).toBe(403)
  expect((await restart({ ...headers, "x-csrf-token": "x".repeat(43) })).status()).toBe(403)

  for (let i = 0; i < 5; i++) {
    const wrong = await restart(headers)
    expect(wrong.status()).toBe(403)
    expect(await wrong.json()).toEqual({ error: "Wrong password." })
  }
  const limited = await restart(headers)
  expect(limited.status()).toBe(429)
  expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0)
  expect((await restart(headers, PASSWORD)).status(), "even the right password waits").toBe(429)

  // A restart a minute ago, as the guard records it in .update: refused before the password is even read.
  const dir = resolve(".update")
  const made = !existsSync(dir)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "restart.json"), JSON.stringify({ at: Date.now() - 60_000 }))
  try {
    const soon = await restart(headers, "not the password", "192.0.2.91")
    expect(soon.status()).toBe(429)
    expect((await soon.json()).error).toContain("less than ten minutes ago")
  } finally {
    rmSync(join(dir, "restart.json"))
    if (made) rmSync(dir, { recursive: true })
  }
  // Still up: nothing above ended the process.
  expect((await request.get("/")).status()).toBe(200)
  await fresh.dispose()
})

test("the updates block: keyboard, an in-page confirmation, the answer read out, phone and tablet widths", async ({ page, errors }) => {
  test.slow()
  await page.goto("/admin")
  await page.getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  const block = page.locator(".admin-update")
  await expect(block.getByRole("heading", { name: "Updates" })).toBeVisible()
  await expect(block).toContainText(`v${(JSON.parse(readFileSync("package.json", "utf8")) as { version: string }).version}`)
  // The test server is started with plain `next start`, not the updater's startup line, so GitHub is not asked.
  await expect(block).toContainText("would only restart the site")
  await expect(block).toContainText("Not checked")

  const open = block.getByRole("button", { name: "Restart and update" })
  await open.focus()
  await page.keyboard.press("Enter")
  await expect(open).toHaveAttribute("aria-expanded", "true")
  await expect(block.getByLabel("Password")).toBeFocused()
  await expect(block).toContainText("goes down for a few minutes")
  await block.getByRole("button", { name: "Cancel" }).focus()
  await page.keyboard.press("Enter")
  await expect(block.getByLabel("Password")).toHaveCount(0)
  await expect(open).toBeFocused()
  await expect(open).toHaveAttribute("aria-expanded", "false")

  await page.keyboard.press("Enter")
  await page.keyboard.type("a wrong password")
  await page.keyboard.press("Enter")
  await expect(block.getByRole("status")).toHaveText("Wrong password.")
  // Chromium reports the refused request itself as a console error; that one is expected.
  errors.splice(0, errors.length, ...errors.filter((e) => !e.includes("status of 403")))

  const view = page.viewportSize()!
  for (const size of [{ width: 390, height: 844 }, { width: 820, height: 1180 }]) {
    await page.setViewportSize(size)
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" })
      await check(page, `updates block, ${colorScheme}, ${size.width} wide`, ".admin-update")
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${size.width} wide scrolls sideways`).toBe(true)
    }
  }
  await page.setViewportSize(view)
})
