// Owner sign in (POST) and sign out (DELETE).
import { checkPassword, checkTotp, endSession, MAX_PASSWORD, SESSION_SECONDS, startSession, COOKIE } from "@/lib/admin/auth"
import { allow, decode, json, notFound, readBody, sameOrigin, securityLog } from "@/lib/admin/guard"
import { clientKey, limiter } from "@/lib/admin/limit"
import { adminConfig } from "@/lib/gallery/config"

const cookie = (value: string, maxAge: number) => `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`

export async function POST(req: Request) {
  const config = adminConfig()
  if (!config) return notFound()
  if (!sameOrigin(req, config)) {
    securityLog("admin.cross-origin", { path: "/admin/session" })
    return json({ error: "Refused." }, 403)
  }
  const key = clientKey(req.headers, config.ipHeader)
  const limits = limiter()
  const wait = limits.wait(key)
  if (wait > 0) {
    const seconds = Math.ceil(wait / 1000)
    securityLog("admin.signin.limited", { client: key, seconds })
    return json({ error: `Too many tries. Wait ${seconds} seconds.` }, 429, { "Retry-After": String(seconds) })
  }
  const done = limits.begin(key)
  try {
    const body = await readBody(req, 4096)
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
      return json({ error: config.totp ? "Wrong password or code." : "Wrong password." }, 401)
    }
    limits.succeed(key)
    securityLog("admin.signin", { client: key })
    return json({ ok: true }, 200, { "Set-Cookie": cookie(startSession(config.secret), SESSION_SECONDS) })
  } finally {
    done()
  }
}

export async function DELETE(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  endSession(ok.nonce)
  securityLog("admin.signout")
  return json({ ok: true }, 200, { "Set-Cookie": cookie("", 0) })
}

export const GET = notFound
