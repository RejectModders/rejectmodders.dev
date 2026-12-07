// The owner's admin page. Off (404) unless the server has a valid admin
// configuration; never in the sitemap, never indexed, never linked from the
// desktop.
import type { Metadata } from "next"
import { cookies } from "next/headers"
import { notFound } from "next/navigation"
import { COOKIE, csrfToken, readSession, recentAttempts } from "@/lib/admin/auth"
import { updateInfo } from "@/lib/admin/update"
import { adminConfig } from "@/lib/gallery/config"
import { readPosts } from "@/lib/gallery/posts"
import { readSettings, view } from "@/lib/gallery/settings"
import { readIndex } from "@/lib/gallery/store"
import { Admin, SignIn } from "./admin"
import { Panels } from "./panels"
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
  if (!nonce) return <main className="admin"><SignIn totp={Boolean(config.totp)} /></main>
  const csrf = csrfToken(config.secret, nonce)
  const [index, saved, posts, update] = await Promise.all([readIndex(config.dir), readSettings(config.dir), readPosts(config.dir), updateInfo()])
  return (
    <main className="admin">
      <Admin csrf={csrf} initial={index}>
        <Panels csrf={csrf} saved={saved} shown={view(saved)} posts={posts} attempts={recentAttempts()} update={update} totp={Boolean(config.totp)} />
      </Admin>
    </main>
  )
}
