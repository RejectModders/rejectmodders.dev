// Owner sign in (POST) and sign out (DELETE).
import { checkPassword, checkTotp, COOKIE, DEVICE_COOKIE, DEVICE_SECONDS, deviceToken, endAllSessions, endSession, isKnownDevice, MAX_PASSWORD, recordAttempt, SESSION_SECONDS, startSession } from "@/lib/admin/auth"
import { allow, cookieValue, decode, json, notFound, readBody, sameOrigin, securityLog } from "@/lib/admin/guard"
import { clientKey, deviceKey, limiter } from "@/lib/admin/limit"
import { adminConfig } from "@/lib/gallery/config"

const cookie = (name: string, value: string, maxAge: number) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`

export async function POST(req: Request) {
  const config = adminConfig()
  if (!config) return notFound()
  if (!sameOrigin(req, config)) {
    securityLog("admin.cross-origin", { path: "/admin/session" })
    return json({ error: "Refused." }, 403)
  }
  // The body is read before an attempt slot is taken, with a time limit, so a
  // slow sender holds no slot and cannot keep sign in busy for anyone else.
  const body = await readBody(req, 4096, 5000)
  const ip = clientKey(req.headers, config.ipHeader)
  const key = isKnownDevice(config.secret, cookieValue(req, DEVICE_COOKIE)) ? deviceKey(ip) : ip
  const limits = limiter()
  const wait = limits.wait(key)
  if (wait > 0) {
    const seconds = Math.ceil(wait / 1000)
    securityLog("admin.signin.limited", { client: key, seconds })
    recordAttempt("held back", key)
    return json({ error: `Too many tries. Wait ${seconds} seconds.` }, 429, { "Retry-After": String(seconds) })
  }
  const done = limits.begin(key)
  try {
    let password = ""
    let code: unknown
    try {
      const data = JSON.parse(decode(body ?? new Uint8Array()))
      if (typeof data?.password === "string") password = data.password
      code = data?.code
    } catch {
      // Treated as a wrong password below.
    }
    const good =
      password.length > 0 &&
      password.length <= MAX_PASSWORD &&
      (await checkPassword(password, config.hash)) &&
      (!config.totp || checkTotp(config.totp, code))
    if (!good) {
      limits.fail(key)
      securityLog("admin.signin.failed", { client: key })
      recordAttempt("wrong", key)
      return json({ error: config.totp ? "Wrong password or code." : "Wrong password." }, 401)
    }
    limits.succeed(key)
    securityLog("admin.signin", { client: key })
    recordAttempt("signed in", key)
    const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" })
    headers.append("Set-Cookie", cookie(COOKIE, startSession(config.secret), SESSION_SECONDS))
    headers.append("Set-Cookie", cookie(DEVICE_COOKIE, deviceToken(config.secret), DEVICE_SECONDS))
    return Response.json({ ok: true }, { headers })
  } finally {
    done()
  }
}

export async function DELETE(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  // ?everywhere ends every session, this one included.
  const everywhere = new URL(req.url).searchParams.has("everywhere")
  if (everywhere) endAllSessions()
  else endSession(ok.nonce)
  securityLog(everywhere ? "admin.signout.everywhere" : "admin.signout")
  return json({ ok: true }, 200, { "Set-Cookie": cookie(COOKIE, "", 0) })
}

export const GET = notFound
