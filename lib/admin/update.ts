// The admin's side of the self-update (scripts/update.mjs). The page shows
// whether GitHub's latest release would pass the start's checks, asked through
// the start's own code but without the download or the audit, and what the
// last start did. The restart route only ends the process: Wings starts it
// again, and the startup line installs whatever passes. Nothing sent to the
// route names a version, an address or a file, so a stolen session can cause
// downtime but never choose what runs.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after } from "next/server"
import { OS_VERSION } from "../site"
import { gitHub, releaseSource } from "../../scripts/update/github.mjs"
import { isNewer, parseVersion, readReleaseKey } from "../../scripts/update/tag.mjs"
import { checkPassword, checkTotp, DEVICE_COOKIE, isKnownDevice, MAX_PASSWORD, recordAttempt } from "./auth"
import { allow, cookieValue, decode, json, readBody, refusalLog, securityLog } from "./guard"
import { clientKey, deviceKey, limiter } from "./limit"

/** The site folder, where the startup line runs and .update lives. */
const root = () => process.cwd()
const updateDir = () => join(/* turbopackIgnore: true */ root(), ".update")

export const CHECK_EVERY = 10 * 60_000
export const RESTART_EVERY = 10 * 60_000
/** Wings counts any exit but 0 as a crash and starts the site again. 75 is "try again later". */
export const RESTART_CODE = 75

export type ReleaseCheck =
  | { state: "unknown" }
  | { state: "none" }
  | { state: "current" | "failed" | "passes"; tag: string }
  | { state: "refused"; tag: string; reason: string }

type Checker = Pick<ReturnType<typeof gitHub>, "latest" | "signedTag" | "onMain">

// fetch failing, a timeout or bad JSON are not GitHub's word on the release, and neither is an error status.
const offline = (error: unknown) => !(error instanceof Error) || error.name !== "Error" || /^GitHub('s)? answer/.test(error.message)

/**
 * What the start would make of GitHub's latest release, up to the download:
 * a vX.Y.Z tag, newer than running, not failed or held, signed with the
 * release key with a tree line, and on main.
 */
export async function checkRelease(gh: Checker, running: string, failed: string[]): Promise<ReleaseCheck> {
  let tag: string | null
  try {
    tag = await gh.latest()
  } catch {
    return { state: "unknown" }
  }
  if (!tag) return { state: "none" }
  if (!parseVersion(tag)) return { state: "refused", tag, reason: "It is not a vX.Y.Z tag." }
  if (!isNewer(tag, running)) return { state: "current", tag }
  if (failed.includes(tag)) return { state: "failed", tag }
  try {
    await gh.onMain(tag, (await gh.signedTag(tag)).commit)
    return { state: "passes", tag }
  } catch (error) {
    return offline(error) ? { state: "unknown" } : { state: "refused", tag, reason: (error as Error).message.slice(0, 300) }
  }
}

/** One check per ttl: later calls share its answer, also while it is still running. */
export function cachedCheck(check: () => Promise<ReleaseCheck>, ttl = CHECK_EVERY) {
  let last: { at: number; result: Promise<ReleaseCheck> } | undefined
  return (now = Date.now()) => {
    if (!last || now - last.at >= ttl || now < last.at) last = { at: now, result: check().catch((): ReleaseCheck => ({ state: "unknown" })) }
    return last.result
  }
}

/** The answer, or "unknown" once ms have passed; a slow check goes on and fills the cache for the next visit. */
export function within<T>(promise: Promise<T>, ms: number, late: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  return Promise.race([promise, new Promise<T>((done) => (timer = setTimeout(done, ms, late)))]).finally(() => clearTimeout(timer))
}

const token = () => process.env.GITHUB_TOKEN || undefined
/** Text from the state file or GitHub for the page: never the token, no control or bidi characters, never long. */
const shown = (value: unknown, max = 300) => {
  const secret = token()
  const text = String(value ?? "").replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").slice(0, max)
  return secret ? text.replaceAll(secret, "[token]") : text
}

export interface UpdateState {
  /** The last start ran scripts/update.mjs, so a restart would update. */
  started: boolean
  installed: string | null
  lastCheck: { at: string; result: string } | null
  failed: string[]
  /** Releases rolled back for a cause that may pass, and when they are tried again. */
  held: { tag: string; until: string }[]
  /** What the last start could not do by itself. */
  attention: string | null
}

/**
 * The updater's record in .update/state.json. The start writes lastCheck just
 * before the site starts (a clean install can follow, up to about 35 minutes),
 * so a check older than an hour before this process began was some other start.
 */
export function readUpdateState(dir = updateDir(), startedAt = Date.now() - process.uptime() * 1000, now = Date.now()): UpdateState {
  let state: { installed?: { tag?: unknown }; lastCheck?: { at?: unknown; result?: unknown }; failed?: unknown; held?: unknown; attention?: unknown } = {}
  try {
    state = JSON.parse(readFileSync(join(dir, "state.json"), "utf8")) ?? {}
  } catch {}
  const at = Date.parse(String(state.lastCheck?.at))
  return {
    started: at > startedAt - 60 * 60_000,
    installed: typeof state.installed?.tag === "string" ? shown(state.installed.tag, 40) : null,
    lastCheck: Number.isFinite(at) ? { at: new Date(at).toISOString(), result: shown(state.lastCheck?.result) } : null,
    failed: Array.isArray(state.failed) ? state.failed.slice(-10).map((tag) => shown(tag, 40)) : [],
    held: Object.entries(state.held && typeof state.held === "object" ? state.held : {})
      .filter(([, hold]) => Number.isFinite(hold?.until) && hold.until > now)
      .slice(-10)
      .map(([tag, hold]) => ({ tag: shown(tag, 40), until: new Date(hold.until).toISOString() })),
    attention: state.attention ? shown(state.attention) : null,
  }
}

/** One check per process every ten minutes, shared by every route bundle. */
function sharedCheck() {
  const key = Symbol.for("rejectos.admin.update-check")
  const g = globalThis as unknown as Record<symbol, ReturnType<typeof cachedCheck> | undefined>
  return (g[key] ??= cachedCheck(async () => {
    const key = readReleaseKey(join(/* turbopackIgnore: true */ root(), "scripts", "update", "release-key.pem"))
    const gh = gitHub({ ...releaseSource, token: token(), key, signal: AbortSignal.timeout(20_000) })
    const { failed, held } = readUpdateState()
    const result = await checkRelease(gh, `v${OS_VERSION}`, [...failed, ...held.map((hold) => hold.tag)])
    return result.state === "refused" ? { ...result, reason: shown(result.reason) } : result
  }))
}

export type UpdateInfo = UpdateState & { running: string; release: ReleaseCheck | null }

/** Everything the Security panel shows. GitHub is only asked when the site started through the updater. */
export async function updateInfo(): Promise<UpdateInfo> {
  const state = readUpdateState()
  const release = state.started ? await within(sharedCheck()(), 4000, { state: "unknown" } as ReleaseCheck) : null
  return { ...state, running: `v${OS_VERSION}`, release }
}

/** Milliseconds until the next restart is allowed. Kept in .update, so it outlasts the restart it guards. */
export function restartWait(dir: string, now: number): number {
  let last = 0
  try {
    last = Number(JSON.parse(readFileSync(join(dir, "restart.json"), "utf8")).at) || 0
  } catch {}
  return last <= now && now - last < RESTART_EVERY ? last + RESTART_EVERY - now : 0
}

const markRestart = (dir: string, now: number) => {
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, "restart.json"), JSON.stringify({ at: now }))
}

const tooSoon = (ms: number) => {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  return json({ error: `The site restarted less than ten minutes ago. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` }, 429, { "Retry-After": String(Math.ceil(ms / 1000)) })
}

/**
 * The POST of /admin/update. restart, now and dir are for the tests: in the
 * site restart ends the process with code 75 once the answer has gone out.
 */
export function restartRoute({
  restart = (code: number) => after(() => process.exit(code)),
  now = Date.now,
  dir = updateDir(),
}: { restart?: (code: number) => void; now?: () => number; dir?: string } = {}) {
  return async function POST(req: Request): Promise<Response> {
    const ok = allow(req)
    if (ok instanceof Response) return ok
    const { config } = ok
    const body = await readBody(req, 4096, 5000)
    const early = restartWait(dir, now())
    if (early > 0) return tooSoon(early)

    // The same limiter, lanes and checks as sign in.
    const ip = clientKey(req.headers, config.ipHeader)
    const key = isKnownDevice(config.secret, cookieValue(req, DEVICE_COOKIE)) ? deviceKey(ip) : ip
    const limits = limiter()
    const wait = limits.wait(key)
    if (wait > 0) {
      const seconds = Math.ceil(wait / 1000)
      refusalLog("admin.update-restart.limited", { client: key, seconds })
      return json({ error: `Too many tries. Wait ${seconds} seconds.` }, 429, { "Retry-After": String(seconds) })
    }
    const done = limits.begin(key)
    try {
      let given: unknown
      try {
        given = JSON.parse(decode(body ?? new Uint8Array()))
      } catch {}
      const { password, code } = (given ?? {}) as { password?: unknown; code?: unknown }
      const good = config.totp
        ? checkTotp(config.totp, code)
        : typeof password === "string" && password.length > 0 && password.length <= MAX_PASSWORD && (await checkPassword(password, config.hash))
      if (!good) {
        limits.fail(key)
        securityLog("admin.update-restart.failed", { client: key })
        recordAttempt("wrong", key)
        // Not 401: the page takes 401 as signed out.
        return json({ error: config.totp ? "Wrong code." : "Wrong password." }, 403)
      }
      limits.succeed(key)
      // Checked again: another request may have restarted while this one checked the password.
      const late = restartWait(dir, now())
      if (late > 0) return tooSoon(late)
      markRestart(dir, now())
      securityLog("admin.update-restart", { client: key })
      restart(RESTART_CODE)
      return json({ ok: true })
    } catch {
      securityLog("admin.error", { kind: "update-restart" })
      return json({ error: "Something went wrong. The site was not restarted." }, 500)
    } finally {
      done()
    }
  }
}
