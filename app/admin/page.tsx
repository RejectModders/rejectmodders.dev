// The owner's admin page. Off (404) unless the server has a valid admin
// configuration; never in the sitemap, never indexed, never linked from the
// desktop.
import type { Metadata } from "next"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { COOKIE, csrfToken, readSession } from "@/lib/admin/auth"
import { adminConfig } from "@/lib/gallery/config"
import { readIndex } from "@/lib/gallery/store"
import { Admin, SignIn } from "./admin"
import "./admin.css"

export const metadata: Metadata = {
  title: { absolute: "Administrator | RejectOS" },
  robots: { index: false, follow: false, nocache: true },
}

export default async function AdminPage() {
  // Reading the cookie first keeps this page out of the build: the
  // configuration only exists on the server at request time.
  const jar = await cookies()
  const config = adminConfig()
  if (!config) notFound()
  const nonce = readSession(config.secret, jar.get(COOKIE)?.value)
  return (
    <main className="admin">
      {nonce ? <Admin csrf={csrfToken(config.secret, nonce)} initial={await readIndex(config.dir)} /> : <SignIn totp={Boolean(config.totp)} />}
    </main>
  )
}
