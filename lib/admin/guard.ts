// Checks shared by every admin route: the area is on, the request comes from
// our own page (Origin and Fetch Metadata), the session cookie is genuine and
// the CSRF token matches it. Responses never say which check failed beyond
// what the owner needs, and logs carry no secrets.
import { adminConfig, type AdminConfig } from "../gallery/config"
import { textNotFound } from "../http"
import { GalleryError } from "../gallery/store"
import { checkCsrf, COOKIE, readSession } from "./auth"
import { logCap } from "@/lib/log-cap"

const NO_STORE = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" }

export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { ...NO_STORE, ...headers } })

/** Takes no arguments, so it can also be a route handler. */
export const notFound = () => textNotFound(NO_STORE)

/** One line per security event. Only the event, the limiter key and a reason. */
export function securityLog(event: string, fields: Record<string, string | number> = {}) {
  console.warn(JSON.stringify({ at: new Date().toISOString(), event, ...fields }))
}

const mayLogRefusal = logCap(30)

/** For refusals anyone can cause: only so many lines a minute reach the log, so a flood cannot hide sign in failures. */
export function refusalLog(event: string, fields: Record<string, string | number> = {}) {
  if (mayLogRefusal()) securityLog(event, fields)
}

/** Changes must come from a page on our own origin. Browsers always send Origin on POST and DELETE. */
export function sameOrigin(req: Request, config: AdminConfig): boolean {
  const site = req.headers.get("sec-fetch-site")
  if (site && site !== "same-origin") return false
  return req.headers.get("origin") === config.origin
}

export function cookieValue(req: Request, name: string): string | undefined {
  for (const part of (req.headers.get("cookie") ?? "").split(";")) {
    const at = part.indexOf("=")
    if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim()
  }
  return undefined
}

/**
 * Reads the body up to `max` bytes and stops there, whatever Content-Length
 * claims, so a large or endless body cannot fill the memory. With `ms`, a
 * body that has not arrived in full by then counts as too large.
 */
export async function readBody(req: Request, max: number, ms = 0): Promise<Uint8Array | null> {
  const stated = Number(req.headers.get("content-length") ?? "0")
  if (stated > max || !req.body) return stated > max ? null : new Uint8Array()
  const reader = req.body.getReader()
  let late = false
  const timer = ms ? setTimeout(() => ((late = true), reader.cancel().catch(() => {})), ms) : undefined
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (late) return null
      if (done) break
      size += value.byteLength
      if (size > max) {
        await reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
  } finally {
    clearTimeout(timer)
  }
  const out = new Uint8Array(size)
  let at = 0
  for (const c of chunks) {
    out.set(c, at)
    at += c.byteLength
  }
  return out
}

export type Allowed = { config: AdminConfig; nonce: string }

/** For changes: on, same origin, signed in, CSRF token. Returns the response to send when refused. A plain form post passes its token as `given`. */
export function allow(req: Request, given = req.headers.get("x-csrf-token")): Allowed | Response {
  const config = adminConfig()
  if (!config) return notFound()
  if (!sameOrigin(req, config)) {
    refusalLog("admin.cross-origin", { path: new URL(req.url).pathname })
    return json({ error: "Refused." }, 403)
  }
  const nonce = readSession(config.secret, cookieValue(req, COOKIE))
  if (!nonce) return json({ error: "Signed out. Sign in again." }, 401)
  if (!checkCsrf(config.secret, nonce, given)) {
    refusalLog("admin.csrf", { path: new URL(req.url).pathname })
    return json({ error: "Refused." }, 403)
  }
  return { config, nonce }
}

/** The answer for a failed change: the gallery's own message, or a plain one for anything unexpected. */
export function failure(err: unknown): Response {
  if (err instanceof GalleryError) return json({ error: err.message }, err.status)
  securityLog("admin.error", { kind: err instanceof Error ? err.name : "unknown" })
  return json({ error: "Something went wrong. Nothing was changed." }, 500)
}

export const decode = (bytes: Uint8Array) => new TextDecoder("utf-8", { fatal: false }).decode(bytes)

/** Reads one JSON change of at most 64 KB with a string `op`, or answers why not. */
export async function readChange<T extends { op: string }>(req: Request): Promise<T | Response> {
  const body = await readBody(req, 64 * 1024)
  if (!body) return json({ error: "Too large." }, 413)
  try {
    const edit = JSON.parse(decode(body))
    if (edit && typeof edit === "object" && typeof edit.op === "string") return edit
  } catch {}
  return json({ error: "Expected one change as JSON." }, 400)
}
