// The admin's update block and restart route, in this process: the release
// check against a fake GitHub on 127.0.0.1, its cache, the state file, and the
// restart route with its exit and clock replaced. The e2e admin suite checks
// the refusals against the real server.
import { expect, test } from "@playwright/test"
import { randomBytes } from "node:crypto"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { csrfToken, startSession, totpCode } from "../../../lib/admin/auth"
import { cachedCheck, checkRelease, readUpdateState, restartRoute, restartWait, within, type ReleaseCheck } from "../../../lib/admin/update"
import { adminConfig } from "../../../lib/gallery/config"
import { gitHub } from "../../../scripts/update/github.mjs"
import { commitOf, fakeGitHub, mainHead, throwawayKey } from "./helpers"

const repo = "owner/site"
const key = throwawayKey()
const files = { "package.json": '{"version":"3.0.0"}\n' }

// A connection to 127.0.0.1 can time out on a busy Windows machine; see run.spec.ts.
test.describe.configure({ retries: 2 })

test.describe("release check", () => {
  test("says whether the latest release passes, without downloading it", async () => {
    const fake = await fakeGitHub(repo, [{ tag: "v3.0.0", files, signer: key.privateKey }], "v3.0.0")
    try {
      const gh = gitHub({ api: fake.api, repo, key: key.publicKey })
      expect(await checkRelease(gh, "v2.1.1", [])).toEqual({ state: "passes", tag: "v3.0.0" })
      expect(fake.seen.some((s) => /tarball|trees|commits/.test(s.path)), "nothing past the tag and main is asked").toBe(false)
      expect(await checkRelease(gh, "v3.0.0", [])).toEqual({ state: "current", tag: "v3.0.0" })
      expect(await checkRelease(gh, "v4.0.0", [])).toEqual({ state: "current", tag: "v3.0.0" })
      expect(await checkRelease(gh, "v2.1.1", ["v3.0.0"])).toEqual({ state: "failed", tag: "v3.0.0" })

      const other = gitHub({ api: fake.api, repo, key: throwawayKey().publicKey })
      const refused = await checkRelease(other, "v2.1.1", [])
      expect(refused).toMatchObject({ state: "refused", tag: "v3.0.0" })
      expect((refused as { reason: string }).reason).toContain("not the release key's")

      fake.answer(`/compare/${mainHead}...${commitOf("v3.0.0")}`, { status: 200, body: { status: "diverged" } })
      expect(await checkRelease(gh, "v2.1.1", [])).toMatchObject({ state: "refused", reason: "The commit of v3.0.0 is not on main." })
      // GitHub erroring or rate limiting is no verdict on the release.
      fake.answer(`/compare/${mainHead}...${commitOf("v3.0.0")}`, { status: 403, body: {} })
      expect(await checkRelease(gh, "v2.1.1", [])).toEqual({ state: "unknown" })
      fake.answer("/releases/latest", { status: 200, body: { tag_name: "v3.0.0-rc.1" } })
      expect(await checkRelease(gh, "v2.1.1", [])).toMatchObject({ state: "refused", tag: "v3.0.0-rc.1" })
      fake.answer("/releases/latest", { status: 500, body: {} })
      expect(await checkRelease(gh, "v2.1.1", [])).toEqual({ state: "unknown" })
    } finally {
      await fake.close()
    }
    const none = await fakeGitHub(repo, [], null)
    const api = none.api
    expect(await checkRelease(gitHub({ api, repo, key: key.publicKey }), "v2.1.1", [])).toEqual({ state: "none" })
    await none.close()
    // Nobody listening any more.
    expect(await checkRelease(gitHub({ api, repo, key: key.publicKey }), "v2.1.1", [])).toEqual({ state: "unknown" })
  })

  test("is asked once per ten minutes, shared while it runs, and a crash is only 'unknown'", async () => {
    let calls = 0
    let fail = false
    const cached = cachedCheck(async () => {
      calls++
      if (fail) throw new Error("boom")
      return { state: "passes", tag: `v1.0.${calls}` }
    })
    const t = 1_000_000
    const [a, b] = await Promise.all([cached(t), cached(t + 1)])
    expect(a).toEqual({ state: "passes", tag: "v1.0.1" })
    expect(b).toBe(a)
    expect(await cached(t + 10 * 60_000 - 1)).toBe(a)
    expect(calls).toBe(1)
    expect(await cached(t + 10 * 60_000)).toEqual({ state: "passes", tag: "v1.0.2" })
    // A clock that went back starts again rather than keeping an answer forever.
    expect(await cached(t)).toEqual({ state: "passes", tag: "v1.0.3" })
    fail = true
    expect(await cached(t + 20 * 60_000)).toEqual({ state: "unknown" })
    expect(calls).toBe(4)
  })

  test("the page waits a few seconds at most, and the check goes on for the next visit", async () => {
    let finish: (value: ReleaseCheck) => void = () => {}
    const slow = new Promise<ReleaseCheck>((done) => (finish = done))
    const started = Date.now()
    expect(await within(slow, 50, { state: "unknown" })).toEqual({ state: "unknown" })
    expect(Date.now() - started).toBeLessThan(2000)
    finish({ state: "none" })
    expect(await within(slow, 50, { state: "unknown" })).toEqual({ state: "none" })
  })
})

test.describe("updater state", () => {
  test("reads .update/state.json and tells a start through the updater from an old record", () => {
    const dir = mkdtempSync(join(tmpdir(), "update-admin-"))
    try {
      const started = Date.parse("2026-12-07T12:00:00Z")
      expect(readUpdateState(dir, started, started)).toEqual({ started: false, installed: null, lastCheck: null, failed: [], held: [], attention: null })
      const write = (at: string, result = "v2.1.1 is up to date") =>
        writeFileSync(join(dir, "state.json"), JSON.stringify({ installed: { tag: "v2.1.1" }, lastCheck: { at, result }, failed: ["v2.0.9"] }))
      write("2026-12-07T11:40:00.000Z")
      expect(readUpdateState(dir, started, started)).toEqual({
        started: true,
        installed: "v2.1.1",
        lastCheck: { at: "2026-12-07T11:40:00.000Z", result: "v2.1.1 is up to date" },
        failed: ["v2.0.9"],
        held: [],
        attention: null,
      })
      // A release held for a later try while its time has not come, and what the start could not do itself, without controls.
      const until = started + 3600_000
      writeFileSync(
        join(dir, "state.json"),
        JSON.stringify({ held: { "v2.2.0": { until, tries: 1 }, "v2.1.9": { until: started - 1, tries: 2 } }, attention: "The clean install of v2.1.1 failed\u009b2K\u202e3 times." }),
      )
      expect(readUpdateState(dir, started, started)).toMatchObject({ held: [{ tag: "v2.2.0", until: new Date(until).toISOString() }], attention: "The clean install of v2.1.1 failed 2K 3 times." })
      write("2026-12-06T09:00:00.000Z")
      expect(readUpdateState(dir, started).started, "a record from a start a day ago").toBe(false)
      const token = `ghp_${randomBytes(18).toString("hex")}`
      process.env.GITHUB_TOKEN = token
      try {
        write("2026-12-07T11:40:00.000Z", `no update: refused ${token}`)
        expect(readUpdateState(dir, started).lastCheck?.result).toBe("no update: refused [token]")
      } finally {
        delete process.env.GITHUB_TOKEN
      }
      writeFileSync(join(dir, "state.json"), "{ half")
      expect(readUpdateState(dir, started).started).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

test.describe("restart route", () => {
  const config = adminConfig()!
  const PASSWORD = process.env.TEST_ADMIN_PASSWORD!

  /** A signed in POST from the page, as the browser sends it. */
  function restartRequest(body: object, ip: string, csrf = true) {
    const session = startSession(config.secret)
    const nonce = session.split(".")[1]
    return new Request(`${config.origin}/admin/update`, {
      method: "POST",
      headers: {
        origin: config.origin,
        "sec-fetch-site": "same-origin",
        cookie: `__Host-rjos-admin=${session}`,
        "cf-connecting-ip": ip,
        "content-type": "application/json",
        ...(csrf ? { "x-csrf-token": csrfToken(config.secret, nonce) } : {}),
      },
      body: JSON.stringify(body),
    })
  }

  function setUp() {
    const dir = mkdtempSync(join(tmpdir(), "update-restart-"))
    const exits: number[] = []
    let clock = Date.parse("2026-12-07T12:00:00Z")
    const POST = restartRoute({ restart: (code) => exits.push(code), now: () => clock, dir })
    const logs: string[] = []
    const warn = console.warn
    console.warn = (line: string) => void logs.push(line)
    return { dir, exits, logs, POST, tick: (ms: number) => (clock += ms), done: () => ((console.warn = warn), rmSync(dir, { recursive: true, force: true })) }
  }

  test("answers, logs one line and exits with 75, then refuses a second restart for ten minutes", async () => {
    expect(config, "playwright.config.ts sets up the admin area").toBeTruthy()
    const t = setUp()
    try {
      expect((await t.POST(restartRequest({ password: PASSWORD }, "192.0.2.150", false))).status).toBe(403)
      expect((await t.POST(restartRequest({ password: "not it" }, "192.0.2.150"))).status).toBe(403)
      expect(t.exits).toEqual([])

      const ok = await t.POST(restartRequest({ password: PASSWORD }, "192.0.2.150"))
      expect(ok.status).toBe(200)
      expect(await ok.json()).toEqual({ ok: true })
      expect(ok.headers.get("cache-control")).toBe("no-store")
      expect(t.exits).toEqual([75])
      const events = t.logs.map((line) => JSON.parse(line).event)
      expect(events.filter((e) => e === "admin.update-restart")).toHaveLength(1)
      expect(t.logs.join("\n")).not.toContain(PASSWORD)

      t.tick(9 * 60_000)
      const again = await t.POST(restartRequest({ password: PASSWORD }, "192.0.2.151"))
      expect(again.status).toBe(429)
      expect((await again.json()).error).toContain("Try again in 1 minute.")
      expect(t.exits).toEqual([75])
      // The guard is a file in .update, so the restart it allowed does not reset it.
      expect(restartWait(t.dir, Date.parse("2026-12-07T12:09:00Z"))).toBe(60_000)

      t.tick(60_000)
      expect((await t.POST(restartRequest({ password: PASSWORD }, "192.0.2.151"))).status).toBe(200)
      expect(t.exits).toEqual([75, 75])
    } finally {
      t.done()
    }
  })

  test("with a second factor it asks for the code, not the password", async () => {
    const t = setUp()
    const before = process.env.ADMIN_TOTP_SECRET
    process.env.ADMIN_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP"
    // Another unit test may have used a later step in this process; codes only ever move forward.
    // The state is made on first use, so make it here when this test runs first.
    const key = Symbol.for("rejectos.admin.sessions")
    const g = globalThis as unknown as Record<symbol, { sessions: Map<string, number>; lastStep: number; attempts: unknown[] }>
    g[key] ??= { sessions: new Map(), lastStep: 0, attempts: [] }
    g[key].lastStep = 0
    try {
      expect((await t.POST(restartRequest({ password: PASSWORD }, "192.0.2.152"))).status).toBe(403)
      expect((await t.POST(restartRequest({ code: "000000x" }, "192.0.2.152"))).status).toBe(403)
      const code = totpCode(adminConfig()!.totp!, Math.floor(Date.now() / 30_000))
      expect((await t.POST(restartRequest({ code }, "192.0.2.152"))).status).toBe(200)
      expect(t.exits).toEqual([75])
    } finally {
      if (before === undefined) delete process.env.ADMIN_TOTP_SECRET
      else process.env.ADMIN_TOTP_SECRET = before
      t.done()
    }
  })
})
