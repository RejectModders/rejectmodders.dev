import type { APIRequestContext, Page } from "@playwright/test"
import { randomBytes } from "node:crypto"
import { request as http } from "node:http"
import sharp from "sharp"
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
  await page.goto("/system")
  await live(page)
  const version = win(page, "/system").getByRole("button", { name: /^\d+\.\d+\.\d+$/ })
  for (let i = 0; i < 7; i++) await version.click()
  await win(page, "/system").getByRole("link", { name: "Administrator" }).click()
  await expect(page).toHaveURL(/\/admin$/)

  await checkBothThemes(page, "admin sign in")
  await page.getByLabel("Password").fill(PASSWORD)
  await page.getByRole("button", { name: "Sign in" }).click()
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible()
  await page.getByPlaceholder("New album name").fill("Road Trip")
  await page.getByRole("button", { name: "Create album" }).click()
  await expect(page.getByRole("status")).toHaveText('Album "Road Trip" created.')
  await page.getByLabel(/Add photos/).setInputFiles([
    { name: "one.jpg", mimeType: "image/jpeg", buffer: await photo("#884422") },
    { name: "two.jpg", mimeType: "image/jpeg", buffer: await photo("#228844") },
  ])
  await page.getByRole("button", { name: "Upload" }).click()
  await expect(page.getByRole("status")).toHaveText("2 photos added.")
  await page.getByLabel("Caption, also read out as the alt text").first().fill("A long empty road")
  await page.getByRole("button", { name: "Save", exact: true }).first().click()
  await expect(page.getByRole("status")).toHaveText("Photo saved.")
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
