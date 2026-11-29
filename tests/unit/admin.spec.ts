import { expect, test } from "@playwright/test"
import { spawnSync } from "node:child_process"
import { createHmac, randomBytes } from "node:crypto"
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join, resolve } from "node:path"
import { crc32, deflateSync } from "node:zlib"
import sharp from "sharp"
import { checkCsrf, checkPassword, checkTotp, csrfToken, DEVICE_SECONDS, deviceToken, endSession, isKnownDevice, readSession, SESSION_SECONDS, startSession, totpCode } from "../../lib/admin/auth"
import { readBody, sameOrigin } from "../../lib/admin/guard"
import { clientKey, createLimiter, deviceKey, FORGET_AFTER, FREE_TRIES, GLOBAL_FAILURES, MAX_WAIT, SLOW_EVERY } from "../../lib/admin/limit"
import { base32, galleryDir, parseHash, readAdminConfig, type AdminConfig } from "../../lib/gallery/config"
import { MAX_FILE_BYTES, processImage, sniff } from "../../lib/gallery/images"
import { applyEdit, change, cleanText, isId, newId, photoFile, readIndex, slugFor, type GalleryIndex } from "../../lib/gallery/store"

const app = process.cwd()
const temp = () => mkdtempSync(join(tmpdir(), "rejectos-unit-"))

function hashWithScript(input: string) {
  const run = spawnSync(process.execPath, ["scripts/admin-hash.mjs"], { input: `${input}\n`, encoding: "utf8" })
  const values = Object.fromEntries(run.stdout.trim().split("\n").filter(Boolean).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]))
  return { run, values }
}

const PASSWORD = "correct horse battery staple"
const made = hashWithScript(PASSWORD)
const validEnv = () => ({
  ADMIN_PASSWORD_HASH: made.values.ADMIN_PASSWORD_HASH,
  ADMIN_SESSION_SECRET: made.values.ADMIN_SESSION_SECRET,
  GALLERY_DIR: temp(),
})

test.describe("sign in", () => {
  test("admin:hash prints a hash that accepts the password and nothing else, and never the password", async () => {
    expect(made.run.status).toBe(0)
    expect(made.run.stdout + made.run.stderr).not.toContain(PASSWORD)
    const hash = parseHash(made.values.ADMIN_PASSWORD_HASH)
    expect(hash).not.toBeNull()
    expect(Buffer.from(made.values.ADMIN_SESSION_SECRET, "base64url").length).toBe(32)
    expect(await checkPassword(PASSWORD, hash!)).toBe(true)
    expect(await checkPassword(`${PASSWORD} `, hash!)).toBe(false)
    expect(await checkPassword("", hash!)).toBe(false)
    const short = hashWithScript("too short")
    expect(short.run.status).toBe(1)
    expect(short.run.stdout).toBe("")
  })

  test("missing or weak settings keep the admin area off, without echoing values", () => {
    const env = validEnv()
    expect(readAdminConfig(env, app).ok).toBe(true)
    const salt = randomBytes(16).toString("base64url")
    const key = randomBytes(32).toString("base64url")
    const broken: Record<string, string>[] = [
      {},
      { ...env, ADMIN_PASSWORD_HASH: "" },
      { ...env, ADMIN_PASSWORD_HASH: "correct horse battery staple" },
      { ...env, ADMIN_PASSWORD_HASH: `scrypt:1024:8:1:${salt}:${key}` },
      { ...env, ADMIN_PASSWORD_HASH: `scrypt:16384:8:1:${randomBytes(4).toString("base64url")}:${key}` },
      { ...env, ADMIN_SESSION_SECRET: "" },
      { ...env, ADMIN_SESSION_SECRET: randomBytes(16).toString("base64url") },
      { ...env, ADMIN_SESSION_SECRET: "change me please change me please change me" },
      { ...env, GALLERY_DIR: "" },
      { ...env, GALLERY_DIR: "gallery" },
      { ...env, GALLERY_DIR: join(app, "public", "gallery") },
      { ...env, GALLERY_DIR: app },
      { ...env, GALLERY_DIR: resolve(app, "..") },
      { ...env, ADMIN_CLIENT_IP_HEADER: "X-Forwarded-For" },
      { ...env, ADMIN_CLIENT_IP_HEADER: "forwarded" },
      { ...env, ADMIN_ORIGIN: "http://rejectmodders.dev" },
      { ...env, ADMIN_ORIGIN: "https://rejectmodders.dev/admin" },
      { ...env, ADMIN_TOTP_SECRET: "not base32 at all!" },
      { ...env, ADMIN_TOTP_SECRET: "MFRGG" },
    ]
    for (const e of broken) {
      const result = readAdminConfig(e, app)
      expect(result.ok, JSON.stringify(Object.keys(e))).toBe(false)
      const said = JSON.stringify(result)
      for (const secret of [env.ADMIN_PASSWORD_HASH, env.ADMIN_SESSION_SECRET]) expect(said).not.toContain(secret)
    }
  })

  test("sessions are signed, short lived, and end on sign out", () => {
    const secret = randomBytes(32)
    const now = Date.now()
    const token = startSession(secret, now)
    const nonce = readSession(secret, token, now)
    expect(nonce).toBeTruthy()
    const flipped = token.slice(0, -1) + (token.endsWith("A") ? "B" : "A")
    expect(readSession(secret, flipped, now)).toBeNull()
    expect(readSession(randomBytes(32), token, now)).toBeNull()
    expect(readSession(secret, token, now + SESSION_SECONDS * 1000 + 1)).toBeNull()
    // Signed correctly but never started (a leaked secret alone is not enough).
    const [expires] = token.split(".")
    const stray = randomBytes(18).toString("base64url")
    const forged = `${expires}.${stray}.${createHmac("sha256", secret).update(`session.${expires}.${stray}`).digest("base64url")}`
    expect(readSession(secret, forged, now)).toBeNull()
    for (const junk of [undefined, "", "a.b.c", `${token}.x`]) expect(readSession(secret, junk, now)).toBeNull()
    endSession(nonce!)
    expect(readSession(secret, token, now)).toBeNull()
  })

  test("the CSRF token belongs to one session", () => {
    const secret = randomBytes(32)
    const token = csrfToken(secret, "nonce-a")
    expect(checkCsrf(secret, "nonce-a", token)).toBe(true)
    expect(checkCsrf(secret, "nonce-b", token)).toBe(false)
    expect(checkCsrf(randomBytes(32), "nonce-a", token)).toBe(false)
    for (const bad of [null, "", "x".repeat(43), "x".repeat(500)]) expect(checkCsrf(secret, "nonce-a", bad)).toBe(false)
  })

  test("changes are accepted only from the site's own origin", () => {
    const config = { origin: "https://rejectmodders.dev" } as AdminConfig
    const req = (headers: Record<string, string>) => new Request("https://rejectmodders.dev/admin/gallery", { method: "POST", headers })
    expect(sameOrigin(req({ origin: "https://rejectmodders.dev" }), config)).toBe(true)
    expect(sameOrigin(req({ origin: "https://rejectmodders.dev", "sec-fetch-site": "same-origin" }), config)).toBe(true)
    const refused: Record<string, string>[] = [
      {},
      { origin: "null" },
      { origin: "https://evil.example" },
      { origin: "https://rejectmodders.dev.evil.example" },
      { origin: "http://rejectmodders.dev" },
      { origin: "https://rejectmodders.dev", "sec-fetch-site": "cross-site" },
      { origin: "https://rejectmodders.dev", "sec-fetch-site": "same-site" },
    ]
    for (const headers of refused) {
      expect(sameOrigin(req(headers), config), JSON.stringify(headers)).toBe(false)
    }
  })

  test("the time based code follows RFC 6238 and works once", () => {
    // RFC 6238 test vector: T = 59 s, SHA-1, last six digits of 94287082.
    expect(totpCode(Buffer.from("12345678901234567890"), 1)).toBe("287082")
    expect(base32("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ")?.toString()).toBe("12345678901234567890")
    const key = randomBytes(20)
    const now = Date.now() + 10 * 60_000
    const code = totpCode(key, Math.floor(now / 30_000))
    expect(checkTotp(key, "000000x", now)).toBe(false)
    expect(checkTotp(key, code, now)).toBe(true)
    expect(checkTotp(key, code, now), "a code works once").toBe(false)
  })
})

test.describe("rate limiting", () => {
  const headers = (h: Record<string, string>) => new Headers(h)
  const KEY = "cf-connecting-ip"

  test("the address comes only from the configured header, and forged extras change nothing", () => {
    expect(clientKey(headers({ [KEY]: "203.0.113.9" }), KEY)).toBe("ip4:203.0.113.9")
    expect(clientKey(headers({ [KEY]: "203.0.113.9", "x-forwarded-for": "1.1.1.1", "x-real-ip": "8.8.8.8" }), KEY)).toBe("ip4:203.0.113.9")
    const forgedSets: Record<string, string>[] = [{ "x-forwarded-for": "198.51.100.1" }, { [KEY]: "1.2.3.4, 5.6.7.8" }, { [KEY]: "localhost" }, { [KEY]: "" }, {}]
    for (const forged of forgedSets) {
      expect(clientKey(headers(forged), KEY), JSON.stringify(forged)).toBe("unknown")
    }
    expect(clientKey(headers({ [KEY]: "2001:db8:1:2:3:4:5:6" }), KEY)).toBe(clientKey(headers({ [KEY]: "2001:db8:1:2:ffff::1" }), KEY))
    expect(clientKey(headers({ [KEY]: "2001:db8:1:2::1" }), KEY)).not.toBe(clientKey(headers({ [KEY]: "2001:db8:1:3::1" }), KEY))
    expect(clientKey(headers({ [KEY]: "::ffff:198.51.100.7" }), KEY)).toBe("ip4:198.51.100.7")
  })

  test("a few free tries, then waits that double, per client, with a global ceiling", () => {
    const limits = createLimiter()
    let t = 1_000_000
    for (let i = 0; i < FREE_TRIES; i++) {
      expect(limits.wait("ip4:attacker", t)).toBe(0)
      limits.fail("ip4:attacker", t)
    }
    expect(limits.wait("ip4:attacker", t)).toBe(1000)
    limits.fail("ip4:attacker", t)
    expect(limits.wait("ip4:attacker", t)).toBe(2000)
    // The owner, on another address, is not held up by someone else's failures.
    expect(limits.wait("ip4:owner", t)).toBe(0)
    for (let i = 0; i < 30; i++) limits.fail("ip4:attacker", t)
    expect(limits.wait("ip4:attacker", t)).toBe(MAX_WAIT)
    t += FORGET_AFTER + 1
    expect(limits.wait("ip4:attacker", t)).toBe(0)
    limits.fail("ip4:owner", t)
    limits.succeed("ip4:owner")
    expect(limits.wait("ip4:owner", t)).toBe(0)

    // Forged addresses each get free tries, but all failures together hit a ceiling.
    const many = createLimiter()
    for (let i = 0; i < GLOBAL_FAILURES; i++) many.fail(`ip4:10.0.${i >> 8}.${i & 255}`, t)
    expect(many.wait("ip4:192.0.2.1", t)).toBe(0)
    expect(many.wait("ip4:192.0.2.2", t)).toBe(SLOW_EVERY)
    expect(many.wait("ip4:192.0.2.1", t + 60 * 60_000 + 1)).toBe(0)
  })

  test("past the ceiling sign in slows down instead of stopping, and known browsers keep their own lane", () => {
    // An attacker with endless addresses who takes every slot for an hour gets
    // the ceiling plus one guess per slot, never a fast brute force.
    const limits = createLimiter()
    const start = 5_000_000
    let guesses = 0
    for (let t = start, i = 0; t < start + 60 * 60_000; t += 100, i++) {
      const key = `ip6:2001:db8:${i.toString(16)}::/64`
      if (limits.wait(key, t) === 0) {
        limits.fail(key, t)
        guesses++
      }
    }
    expect(guesses).toBeLessThanOrEqual(GLOBAL_FAILURES + (60 * 60_000) / SLOW_EVERY + 1)
    // A stranger, even the owner on a new browser, waits at most one slot, never an hour.
    const owner = limits.wait("ip4:198.51.100.10", start + 60 * 60_000)
    expect(owner).toBeLessThanOrEqual(SLOW_EVERY)
    // A browser that signed in before is untouched by the flood, even behind the attacker's address.
    expect(limits.wait(deviceKey("ip6:2001:db8:0::/64"), start + 60 * 60_000)).toBe(0)
    // And that lane has the same limits of its own.
    const known = deviceKey("ip4:198.51.100.10")
    for (let i = 0; i < FREE_TRIES; i++) limits.fail(known, start)
    expect(limits.wait(known, start)).toBe(1000)
  })

  test("the device cookie is signed, expires and cannot be made without the secret", () => {
    const secret = randomBytes(32)
    const now = Date.now()
    const token = deviceToken(secret, now)
    expect(isKnownDevice(secret, token, now)).toBe(true)
    expect(isKnownDevice(randomBytes(32), token, now)).toBe(false)
    expect(isKnownDevice(secret, token, now + DEVICE_SECONDS * 1000 + 1)).toBe(false)
    const [expires, mac] = token.split(".")
    expect(isKnownDevice(secret, `${Number(expires) + 1000}.${mac}`, now)).toBe(false)
    expect(isKnownDevice(secret, undefined, now)).toBe(false)
    expect(isKnownDevice(secret, "", now)).toBe(false)
  })

  test("only one attempt per client runs at a time", () => {
    const limits = createLimiter()
    const done = limits.begin("ip4:192.0.2.5")
    expect(limits.wait("ip4:192.0.2.5")).toBeGreaterThan(0)
    done()
    expect(limits.wait("ip4:192.0.2.5")).toBe(0)
  })
})

/** A PNG header that claims a huge picture, with almost no data behind it. */
function bombPng(width: number, height: number) {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr.set([8, 2, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(Buffer.alloc(1024))), chunk("IEND", Buffer.alloc(0))])
}

test.describe("upload validation", () => {
  test("photos are redrawn and lose EXIF, GPS and every other metadata", async () => {
    const jpeg = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#cc3333" } })
      .withExif({ IFD0: { Copyright: "secret owner", ImageDescription: "at home" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "38/1 37/1 0/1", GPSLongitudeRef: "W", GPSLongitude: "90/1 11/1 0/1" } })
      .jpeg()
      .toBuffer()
    const before = await sharp(jpeg).metadata()
    expect(before.exif).toBeDefined()
    expect(jpeg.includes("secret owner")).toBe(true)

    const out = await processImage(jpeg)
    expect(out.ok).toBe(true)
    if (!out.ok) return
    for (const file of [out.image.full, out.image.thumb]) {
      const meta = await sharp(file).metadata()
      expect(meta.format).toBe("webp")
      expect(meta.exif).toBeUndefined()
      expect(meta.xmp).toBeUndefined()
      expect(meta.iptc).toBeUndefined()
      expect(file.includes("secret owner")).toBe(false)
      expect(file.includes("GPS")).toBe(false)
    }
    expect([out.image.width, out.image.height]).toEqual([64, 48])
  })

  test("the EXIF orientation is applied before it is dropped", async () => {
    const sideways = await sharp({ create: { width: 60, height: 40, channels: 3, background: "#3366cc" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer()
    const out = await processImage(sideways)
    expect(out.ok && [out.image.width, out.image.height]).toEqual([40, 60])
  })

  test("the type is decided by the bytes; SVG, fakes, bombs and oversize files are refused", async () => {
    const png = await sharp({ create: { width: 8, height: 8, channels: 4, background: "#0000" } }).png().toBuffer()
    expect(sniff(png)).toBe("png")
    expect((await processImage(png)).ok).toBe(true)
    const refused: [string, Uint8Array][] = [
      ["svg", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>')],
      ["text named .jpg", Buffer.from("this is only text, whatever the name says")],
      ["html", Buffer.from("<!doctype html><title>x</title><script>alert(1)</script>")],
      ["gif", Buffer.concat([Buffer.from("GIF89a"), Buffer.alloc(32)])],
      ["heic", Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypheic"), Buffer.alloc(32)])],
      ["jpeg magic then junk", Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), randomBytes(2000)])],
      ["decompression bomb", bombPng(30000, 30000)],
      ["empty", new Uint8Array()],
      ["oversize", Buffer.alloc(MAX_FILE_BYTES + 1)],
    ]
    for (const [label, bytes] of refused) {
      const started = Date.now()
      const out = await processImage(bytes)
      expect(out.ok, label).toBe(false)
      expect(Date.now() - started, `${label} is refused quickly`).toBeLessThan(5000)
    }
  })

  test("request bodies are cut off at the limit whatever Content-Length says", async () => {
    const stream = () =>
      new ReadableStream({
        start(c) {
          for (let i = 0; i < 4; i++) c.enqueue(new Uint8Array(1024))
          c.close()
        },
      })
    const post = (headers: Record<string, string> = {}) => new Request("http://localhost/x", { method: "POST", body: stream(), headers, duplex: "half" } as RequestInit)
    expect(await readBody(post(), 2048)).toBeNull()
    expect(await readBody(post({ "content-length": "10" }), 2048)).toBeNull()
    expect(await readBody(post({ "content-length": "999999" }), 2048)).toBeNull()
    expect((await readBody(post(), 8192))?.length).toBe(4096)
  })

  test("a body that trickles in is given up on after the time limit", async () => {
    const slow = () =>
      new Request("http://localhost/x", {
        method: "POST",
        body: new ReadableStream({ start: (c) => c.enqueue(new Uint8Array(10)) }),
        duplex: "half",
      } as RequestInit)
    // Without a limit the read waits as long as the sender likes.
    const pending = await Promise.race([readBody(slow(), 4096), new Promise((r) => setTimeout(() => r("still waiting"), 500))])
    expect(pending).toBe("still waiting")
    const started = Date.now()
    expect(await readBody(slow(), 4096, 300)).toBeNull()
    expect(Date.now() - started).toBeLessThan(2000)
  })

  test("AVIF files that put the generic brand first are recognised", async () => {
    const avif = await sharp({ create: { width: 16, height: 16, channels: 3, background: "#cc3333" } }).avif().toBuffer()
    const mif1 = Buffer.from(avif)
    mif1.write("mif1", 8, "latin1")
    expect(sniff(avif)).toBe("avif")
    expect(sniff(mif1)).toBe("avif")
    expect((await processImage(mif1)).ok).toBe(true)
    // Without AVIF among the compatible brands it is not an AVIF file.
    const other = Buffer.from(mif1)
    other.write("xxxxxxxxxxxx", 16, "latin1")
    expect(sniff(other)).toBeNull()
  })
})

test.describe("path handling", () => {
  test("only ids this code made ever become file names", () => {
    const dir = temp()
    const id = newId()
    expect(isId(id)).toBe(true)
    expect(photoFile(dir, id)).toBe(join(dir, "photos", `${id}.webp`))
    expect(photoFile(dir, id, true)).toBe(join(dir, "photos", `${id}-t.webp`))
    for (const bad of ["../index", "..\\index", "%2e%2e%2findex", "A".repeat(32), "0".repeat(31), `${"0".repeat(32)}/..`, `${"0".repeat(32)}\0`, "", "/etc/passwd", "C:\\Windows"]) {
      expect(() => photoFile(dir, bad), bad).toThrow()
      expect(isId(bad)).toBe(false)
    }
  })

  test("the gallery folder is absolute and may sit in the app, away from what is served or thrown away", () => {
    const outside = temp()
    expect(galleryDir({ GALLERY_DIR: outside }, app)).toBe(resolve(outside))
    for (const dir of [join(app, "gallery"), join(app, "data", "photos")]) {
      expect(galleryDir({ GALLERY_DIR: dir }, app), dir).toBe(resolve(dir))
    }
    const refused = ["", "photos", "./photos", app, resolve(app, ".."), join(app, "..", basename(app))]
    for (const folder of ["public", "Public", ".next", "node_modules", ".git"]) refused.push(join(app, folder), join(app, folder, "gallery"))
    for (const dir of refused) {
      expect(galleryDir({ GALLERY_DIR: dir }, app), dir).toBeNull()
    }
  })

  test("a hand edited index cannot smuggle a path or a bad record in", async () => {
    const dir = temp()
    mkdirSync(join(dir, "photos"))
    const good = { id: newId(), name: "Ok", caption: "", width: 4, height: 3, added: "2026-11-29" }
    writeFileSync(
      join(dir, "index.json"),
      JSON.stringify({
        albums: [
          { id: newId(), slug: "fine", name: "Fine", photos: [good, { ...good, id: "../../../etc/passwd" }, { ...good, id: newId(), width: -1 }] },
          { id: newId(), slug: "../../etc", name: "Bad", photos: [] },
          { id: "../x", slug: "x", name: "Bad", photos: [] },
        ],
      }),
    )
    const index = await readIndex(dir)
    expect(index.albums.map((a) => a.slug)).toEqual(["fine"])
    expect(index.albums[0].photos.map((p) => p.id)).toEqual([good.id])
  })

  test("changes run one at a time and replace the index whole", async () => {
    const dir = temp()
    await Promise.all(Array.from({ length: 20 }, (_, i) => change(dir, (index) => applyEdit(index, { op: "create-album", name: `Trip ${i % 5}` }))))
    const index = await readIndex(dir)
    expect(index.albums).toHaveLength(20)
    expect(new Set(index.albums.map((a) => a.slug)).size).toBe(20)
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([])
    // A failing change leaves the index as it was.
    await expect(change(dir, (i) => applyEdit(i, { op: "order-albums", ids: [index.albums[0].id] }))).rejects.toThrow()
    expect((await readIndex(dir)).albums.map((a) => a.id)).toEqual(index.albums.map((a) => a.id))
  })

  test("names are plain text with limits, and slugs are safe", () => {
    expect(cleanText("  Summer\u202e\u0000 2026\n ", 120, "Name")).toBe("Summer 2026")
    expect(() => cleanText("x".repeat(121), 120, "Name")).toThrow()
    expect(() => cleanText(" \u200b ", 120, "Name")).toThrow()
    expect(() => cleanText(42, 120, "Name")).toThrow()
    expect(slugFor("../../Éte à Paris!", [])).toBe("ete-a-paris")
    expect(slugFor("***", [])).toBe("album")
    expect(slugFor("Trip", ["trip", "trip-2"])).toBe("trip-3")
    const index: GalleryIndex = { albums: [] }
    expect(() => applyEdit(index, { op: "rename-album", album: "../x", name: "y" })).toThrow()
    expect(() => applyEdit(index, { op: "nope" } as never)).toThrow()
  })
})
