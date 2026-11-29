// Owner sign in: password check, sessions, the CSRF token and the optional
// time based code. Sessions live in this process only, so a restart signs
// the owner out; the cookie is signed so a guessed or edited one is refused
// before the session list is even consulted.
import { createHmac, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import type { PasswordHash } from "../gallery/config"

export const COOKIE = "__Host-rjos-admin"
export const SESSION_SECONDS = 60 * 60
const MAX_SESSIONS = 4
export const MAX_PASSWORD = 1024

/** Shared by every route bundle in this process. */
function state() {
  const key = Symbol.for("rejectos.admin.sessions")
  type State = { sessions: Map<string, number>; lastStep: number; attempts: Attempt[] }
  const g = globalThis as unknown as Record<symbol, State | undefined>
  const s: State = (g[key] ??= { sessions: new Map(), lastStep: 0, attempts: [] })
  // A state made by code from before the attempt list existed (a dev reload) gets one.
  s.attempts ??= []
  return s
}

/** One checked sign in for the owner's security panel: never the password or code, only when, how it went and the limiter key. Refused requests stay out, so a flood cannot push real entries off the list. */
export interface Attempt {
  at: string
  outcome: "signed in" | "wrong"
  client: string
}
const ATTEMPTS_MAX = 50

export function recordAttempt(outcome: Attempt["outcome"], client: string, now = Date.now()) {
  const { attempts } = state()
  attempts.unshift({ at: new Date(now).toISOString(), outcome, client: client.slice(0, 80) })
  attempts.length = Math.min(attempts.length, ATTEMPTS_MAX)
}

/** The latest attempts since the server started, newest first. */
export const recentAttempts = (): Attempt[] => state().attempts.map((a) => ({ ...a }))

export function safeEqual(a: Buffer | string, b: Buffer | string): boolean {
  const x = Buffer.isBuffer(a) ? a : Buffer.from(a)
  const y = Buffer.isBuffer(b) ? b : Buffer.from(b)
  // Compare equal length buffers only; the length itself is not secret here.
  return x.length === y.length && timingSafeEqual(x, y)
}

export function checkPassword(password: string, hash: PasswordHash): Promise<boolean> {
  return new Promise((done) => {
    const { N, r, p, salt, key } = hash
    scrypt(password.normalize("NFC"), salt, key.length, { N, r, p, maxmem: 256 * N * r * p }, (err, derived) => {
      done(!err && safeEqual(derived, key))
    })
  })
}

const sign = (secret: Buffer, text: string) => createHmac("sha256", secret).update(text).digest("base64url")

/** Starts a session and returns the cookie value. A new nonce each time, so a planted cookie never becomes valid. */
export function startSession(secret: Buffer, now = Date.now()): string {
  const { sessions } = state()
  for (const [nonce, expires] of sessions) if (expires <= now) sessions.delete(nonce)
  while (sessions.size >= MAX_SESSIONS) sessions.delete(sessions.keys().next().value!)
  const nonce = randomBytes(18).toString("base64url")
  const expires = now + SESSION_SECONDS * 1000
  sessions.set(nonce, expires)
  return `${expires}.${nonce}.${sign(secret, `session.${expires}.${nonce}`)}`
}

const TOKEN = /^(\d{13})\.([A-Za-z0-9_-]{24})\.([A-Za-z0-9_-]{43})$/

/** The session nonce when the cookie is genuine, current and not signed out. */
export function readSession(secret: Buffer, token: string | undefined, now = Date.now()): string | null {
  const m = TOKEN.exec(token ?? "")
  if (!m) return null
  const [, expires, nonce, mac] = m
  if (!safeEqual(mac, sign(secret, `session.${expires}.${nonce}`))) return null
  if (Number(expires) <= now || state().sessions.get(nonce) !== Number(expires)) return null
  return nonce
}

export const endSession = (nonce: string) => void state().sessions.delete(nonce)

/** Ends every session, for tests and for a password change without a restart. */
export const endAllSessions = () => state().sessions.clear()

export const DEVICE_COOKIE = "__Host-rjos-device"
export const DEVICE_SECONDS = 90 * 24 * 60 * 60

/** Given after a good sign in. It grants nothing but a separate sign in limit lane; changing the secret voids every one. */
export function deviceToken(secret: Buffer, now = Date.now()): string {
  const expires = now + DEVICE_SECONDS * 1000
  return `${expires}.${sign(secret, `device.${expires}`)}`
}

export function isKnownDevice(secret: Buffer, token: string | undefined, now = Date.now()): boolean {
  const m = /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(token ?? "")
  return !!m && Number(m[1]) > now && safeEqual(m[2], sign(secret, `device.${m[1]}`))
}

export const csrfToken = (secret: Buffer, nonce: string) => sign(secret, `csrf.${nonce}`)

export function checkCsrf(secret: Buffer, nonce: string, given: string | null): boolean {
  return typeof given === "string" && given.length < 100 && safeEqual(given, csrfToken(secret, nonce))
}

/** RFC 6238 code for one 30 second step. */
export function totpCode(key: Buffer, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const mac = createHmac("sha1", key).update(counter).digest()
  const at = mac[mac.length - 1] & 15
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0")
}

/** Accepts the code for now or one step either side, and never the same step twice. */
export function checkTotp(key: Buffer, code: unknown, now = Date.now()): boolean {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return false
  const s = state()
  const step = Math.floor(now / 30_000)
  let matched = 0
  for (const at of [step - 1, step, step + 1]) if (safeEqual(totpCode(key, at), code)) matched = at
  if (!matched || matched <= s.lastStep) return false
  s.lastStep = matched
  return true
}
