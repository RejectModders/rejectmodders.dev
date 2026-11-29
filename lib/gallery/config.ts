// Gallery and owner sign in settings, read from the server environment on
// every call. Anything missing or weak turns the admin area off (404) rather
// than running it half protected. Values are never logged, only which
// variable is wrong.
import { isAbsolute, relative, resolve, sep } from "node:path"
import { SITE_URL } from "../site"

type Env = Record<string, string | undefined>

export interface PasswordHash {
  N: number
  r: number
  p: number
  salt: Buffer
  key: Buffer
}

export interface AdminConfig {
  hash: PasswordHash
  secret: Buffer
  totp: Buffer | null
  /** The only origin allowed to send changes, such as https://rejectmodders.dev. */
  origin: string
  /** The one request header that carries the visitor's address, set by our own edge. */
  ipHeader: string
  dir: string
}

/** True when `child` is `parent` or anywhere below it. */
export function inside(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return rel === "" || (rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
}

// Folders of the app that are served to visitors, or thrown away by an install or a build.
const OFF_LIMITS = ["public", ".next", "node_modules", ".git"]

/**
 * Whether `dir` may hold the gallery. Anywhere may, the app folder's own
 * subfolders included, except the app folder itself or one above it (the app and
 * its settings would sit among the photos) and anything in OFF_LIMITS.
 */
export function galleryAllowed(app: string, dir: string): boolean {
  if (inside(dir, app)) return false
  return !inside(app, dir) || !OFF_LIMITS.includes(relative(app, dir).split(sep)[0].toLowerCase())
}

/** The gallery folder from GALLERY_DIR: an absolute path that may hold it. Null when unset or unsafe. */
export function galleryDir(env: Env = process.env, app = process.cwd()): string | null {
  const raw = env.GALLERY_DIR?.trim()
  if (!raw || !isAbsolute(raw)) return null
  const dir = resolve(raw)
  // Only compares paths; nothing in the app folder is read, so the build need not trace it.
  const root = resolve(/* turbopackIgnore: true */ app)
  return galleryAllowed(root, dir) ? dir : null
}

const B64URL = /^[A-Za-z0-9_-]+$/
const HASH = /^scrypt:(\d{1,8}):(\d{1,3}):(\d{1,3}):([A-Za-z0-9_-]+):([A-Za-z0-9_-]+)$/

/** Parses `scrypt:N:r:p:salt:key` as printed by `npm run admin:hash`, refusing weak settings. */
export function parseHash(value: string | undefined): PasswordHash | null {
  const m = HASH.exec(value?.trim() ?? "")
  if (!m) return null
  const [N, r, p] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const salt = Buffer.from(m[4], "base64url")
  const key = Buffer.from(m[5], "base64url")
  const powerOfTwo = (N & (N - 1)) === 0
  if (!powerOfTwo || N < 16384 || N > 1048576 || r < 8 || r > 32 || p < 1 || p > 4) return null
  if (salt.length < 16 || key.length < 32 || key.length > 64) return null
  return { N, r, p, salt, key }
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"

export function base32(value: string): Buffer | null {
  const clean = value.replace(/[\s=]/g, "").toUpperCase()
  if (!clean || [...clean].some((c) => !BASE32.includes(c))) return null
  let bits = ""
  for (const c of clean) bits += BASE32.indexOf(c).toString(2).padStart(5, "0")
  const bytes = bits.match(/.{8}/g) ?? []
  return Buffer.from(bytes.map((b) => parseInt(b, 2)))
}

function origin(value: string | undefined): string | null {
  const raw = (value?.trim() || SITE_URL).replace(/\/$/, "")
  try {
    const url = new URL(raw)
    const local = url.hostname === "localhost" || url.hostname === "127.0.0.1"
    if (url.origin !== raw || (url.protocol !== "https:" && !(local && url.protocol === "http:"))) return null
    return url.origin
  } catch {
    return null
  }
}

/**
 * The header our own edge overwrites with the visitor's address. Headers that
 * a client can append to (X-Forwarded-For, Forwarded) are refused: the first
 * entries are whatever the client sent.
 */
function ipHeader(value: string | undefined): string | null {
  const name = (value?.trim() || "cf-connecting-ip").toLowerCase()
  if (!/^[a-z0-9-]{1,64}$/.test(name) || name === "x-forwarded-for" || name === "forwarded") return null
  return name
}

export type ConfigResult = { ok: true; config: AdminConfig } | { ok: false; problem: string }

export function readAdminConfig(env: Env = process.env, app = process.cwd()): ConfigResult {
  const problem = (p: string): ConfigResult => ({ ok: false, problem: p })
  if (!env.ADMIN_PASSWORD_HASH && !env.ADMIN_SESSION_SECRET) return problem("not configured")
  const hash = parseHash(env.ADMIN_PASSWORD_HASH)
  if (!hash) return problem("ADMIN_PASSWORD_HASH is missing or weak; run npm run admin:hash")
  const rawSecret = env.ADMIN_SESSION_SECRET?.trim() ?? ""
  const secret = B64URL.test(rawSecret) ? Buffer.from(rawSecret, "base64url") : Buffer.alloc(0)
  if (secret.length < 32) return problem("ADMIN_SESSION_SECRET is missing or shorter than 32 bytes")
  if (secret.equals(hash.key) || secret.equals(hash.salt)) return problem("ADMIN_SESSION_SECRET must not reuse the hash")
  let totp: Buffer | null = null
  if (env.ADMIN_TOTP_SECRET?.trim()) {
    totp = base32(env.ADMIN_TOTP_SECRET)
    // Set but broken is refused, so a typo never silently drops the second factor.
    if (!totp || totp.length < 16) return problem("ADMIN_TOTP_SECRET is not a base32 secret of at least 16 bytes")
  }
  const allowed = origin(env.ADMIN_ORIGIN)
  if (!allowed) return problem("ADMIN_ORIGIN must be an https origin with no path")
  const header = ipHeader(env.ADMIN_CLIENT_IP_HEADER)
  if (!header) return problem("ADMIN_CLIENT_IP_HEADER must name a header your proxy overwrites, not X-Forwarded-For")
  const dir = galleryDir(env, app)
  if (!dir) return problem("GALLERY_DIR must be an absolute folder, not the app folder or above it, and not in public, .next, node_modules or .git")
  return { ok: true, config: { hash, secret, totp, origin: allowed, ipHeader: header, dir } }
}

const warned = new Set<string>()

/** The admin settings, or null when the admin area is off. Says why once per process. */
export function adminConfig(): AdminConfig | null {
  const result = readAdminConfig()
  if (result.ok) return result.config
  if (result.problem !== "not configured" && !warned.has(result.problem)) {
    warned.add(result.problem)
    console.warn(JSON.stringify({ event: "admin.off", reason: result.problem }))
  }
  return null
}
