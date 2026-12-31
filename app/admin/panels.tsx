"use client"

import Link from "next/link"
import { useRef, useState, type FormEvent } from "react"
import type { Attempt } from "@/lib/admin/auth"
import type { ReleaseCheck, UpdateInfo } from "@/lib/admin/update"
import type { Post } from "@/lib/gallery/posts"
import type { Settings, SiteSettings } from "@/lib/gallery/settings"

/** Sends one JSON change and keeps a message for the panel's own status line. */
function useSave(csrf: string) {
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  async function save<T>(url: string, change: object, done: string): Promise<T | null> {
    setBusy(true)
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(change) }).catch(() => null)
    if (res?.status === 401) location.reload()
    const body = await res?.json().catch(() => null)
    setBusy(false)
    setMessage(res?.ok ? done : (body?.error ?? "The server could not be reached."))
    return res?.ok ? body : null
  }
  return { message, busy, save }
}

const form = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault()
  return new FormData(e.currentTarget)
}

function Status({ csrf, shown }: { csrf: string; shown: SiteSettings }) {
  const { message, busy, save } = useSave(csrf)
  return (
    <section className="admin-panel" aria-labelledby="p-status">
      <h2 id="p-status">Status</h2>
      <form
        className="admin-form"
        onSubmit={(e) => {
          const d = form(e)
          save("/admin/settings", { op: "status", open: d.get("open") === "on", line: d.get("line"), now: String(d.get("now")).split("\n") }, "Status saved. Home, About, Hire and the terminal show it now.")
        }}
      >
        <label className="admin-check"><input type="checkbox" name="open" defaultChecked={shown.open} /> Open to opportunities</label>
        <label>Status line (optional)<input className="input" name="line" defaultValue={shown.line} maxLength={120} /></label>
        <label>What I am doing now, one line each (up to 8)<textarea className="input" name="now" defaultValue={shown.now.join("\n")} rows={5} /></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>Save status</button>
        <p role="status" className="admin-note">{message}</p>
      </form>
    </section>
  )
}

function Announcement({ csrf, saved }: { csrf: string; saved: Settings["announcement"] }) {
  const { message, busy, save } = useSave(csrf)
  return (
    <section className="admin-panel" aria-labelledby="p-note">
      <h2 id="p-note">Announcement</h2>
      <p className="muted">Visitors see it once per visit as a notification.</p>
      <form
        className="admin-form"
        onSubmit={(e) => {
          const d = form(e)
          const on = d.get("on") === "on"
          save("/admin/settings", { op: "announcement", on, text: d.get("text"), href: d.get("href") }, on ? "Announcement is on." : "Announcement is off.")
        }}
      >
        <label className="admin-check"><input type="checkbox" name="on" defaultChecked={saved?.on} /> Show it</label>
        <label>Message<textarea className="input" name="text" defaultValue={saved?.text} maxLength={280} rows={3} /></label>
        <label>Link (optional, https)<input className="input" name="href" type="url" inputMode="url" pattern="https://.*" defaultValue={saved?.href} maxLength={500} placeholder="https://" /></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>Save announcement</button>
        <p role="status" className="admin-note">{message}</p>
      </form>
    </section>
  )
}

function Music({ csrf, shown }: { csrf: string; shown: SiteSettings }) {
  const { message, busy, save } = useSave(csrf)
  return (
    <section className="admin-panel" aria-labelledby="p-music">
      <h2 id="p-music">Music</h2>
      <form
        className="admin-form"
        onSubmit={(e) => {
          const d = form(e)
          save("/admin/settings", { op: "playlist", url: d.get("url"), name: d.get("name") }, "Playlist saved.")
        }}
      >
        <label>Spotify playlist address<input className="input" name="url" type="url" inputMode="url" defaultValue={shown.playlist.href} maxLength={500} required placeholder="https://open.spotify.com/playlist/..." /></label>
        <label>Name shown in Music<input className="input" name="name" defaultValue={shown.playlist.name} maxLength={80} required /></label>
        <button type="submit" className="btn btn-primary" disabled={busy}>Save playlist</button>
        <p role="status" className="admin-note">{message}</p>
      </form>
    </section>
  )
}

function Writing({ csrf, initial }: { csrf: string; initial: Post[] }) {
  const { message, busy, save } = useSave(csrf)
  const [posts, setPosts] = useState(initial)
  const [selected, setSelected] = useState("")
  const post = posts.find((p) => p.id === selected)
  const run = async (change: object, done: string) => {
    const body = await save<{ posts: Post[] }>("/admin/posts", change, done)
    if (body) setPosts(body.posts)
    return body?.posts
  }
  async function publish(post: Post, box: HTMLFormElement) {
    if (post.published) return void run({ op: "publish-post", post: post.id, published: false }, "Unpublished. It is a draft again.")
    // What goes out is what is in the box, saved or not.
    if (!box.reportValidity()) return
    const d = new FormData(box)
    if (await run({ op: "edit-post", post: post.id, title: d.get("title"), body: d.get("body") }, "Post saved."))
      await run({ op: "publish-post", post: post.id, published: true }, "Published.")
  }
  return (
    <section className="admin-panel admin-wide" aria-labelledby="p-writing">
      <h2 id="p-writing">Writing</h2>
      <div className="admin-row">
        <label className="sr-only" htmlFor="post-pick">Post</label>
        <select id="post-pick" className="input" value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">New post</option>
          {posts.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.published ? "published" : "draft"})</option>)}
        </select>
        {post?.published && <Link href={`/writing/${post.slug}`} className="btn" prefetch={false}>View</Link>}
      </div>
      <form
        key={post?.id ?? "new"}
        className="admin-form"
        onSubmit={async (e) => {
          const d = form(e)
          if (post) return void run({ op: "edit-post", post: post.id, title: d.get("title"), body: d.get("body") }, "Post saved.")
          const next = await run({ op: "create-post", title: d.get("title"), body: d.get("body") }, "Draft saved. Publish it when it is ready.")
          if (next) setSelected(next[0].id)
        }}
      >
        <label>Title<input className="input" name="title" defaultValue={post?.title} maxLength={120} required /></label>
        <label>
          Text
          <textarea className="input" name="body" defaultValue={post?.body} maxLength={20000} rows={12} required aria-describedby="post-help" />
        </label>
        <p id="post-help" className="muted">A blank line starts a new paragraph. Start a line with # or ## for a heading. Links: paste an https address, or write [label](https://...).</p>
        <div className="admin-row">
          <button type="submit" className="btn btn-primary" disabled={busy}>{post ? "Save" : "Save draft"}</button>
          {post && (
            <>
              <button type="button" className="btn" disabled={busy} onClick={(e) => publish(post, e.currentTarget.form!)}>
                {post.published ? "Unpublish" : "Publish"}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => confirm(`Delete "${post.title}"? This cannot be undone.`) && run({ op: "delete-post", post: post.id }, "Post deleted.").then((next) => next && setSelected(""))}
              >
                Delete
              </button>
            </>
          )}
        </div>
        <p role="status" className="admin-note">{message}</p>
      </form>
    </section>
  )
}

const OUTCOME = { "signed in": "Signed in", wrong: "Wrong password or code" }

function releaseText(release: ReleaseCheck | null) {
  if (!release) return "Not checked, since this start did not run the updater."
  switch (release.state) {
    case "unknown":
      return "Could not check."
    case "none":
      return "There is no release on GitHub."
    case "current":
      return `${release.tag}, not newer than the version running.`
    case "failed":
      return `${release.tag}, which failed or was rolled back before and is skipped for now.`
    case "passes":
      return `${release.tag} passes the checks. A restart installs it if the download, the file check and npm audit pass too.`
    case "refused":
      return `${release.tag} does not pass: ${release.reason}`
  }
}

/** The running version, what GitHub offers, the last start's result, and Restart and update. */
function Update({ csrf, info, totp }: { csrf: string; info: UpdateInfo; totp: boolean }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const opener = useRef<HTMLButtonElement>(null)
  const close = () => {
    setOpen(false)
    opener.current?.focus()
  }
  async function restart(e: FormEvent<HTMLFormElement>) {
    const secret = form(e).get("secret")
    setBusy(true)
    setMessage("")
    const res = await fetch("/admin/update", { method: "POST", headers: { "content-type": "application/json", "x-csrf-token": csrf }, body: JSON.stringify(totp ? { code: secret } : { password: secret }) }).catch(() => null)
    if (res?.status === 401) return location.reload()
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (res?.ok) close()
    setMessage(res?.ok ? "Restarting now. The site is down for a few minutes while it checks, installs and builds. Then reload this page and sign in again." : (body?.error ?? "The server could not be reached."))
  }
  return (
    <div className="admin-update">
      <h3 id="p-update">Updates</h3>
      <dl className="admin-facts">
        <dt>Running</dt>
        <dd>{info.running}</dd>
        <dt>Latest release</dt>
        <dd>{releaseText(info.release)}</dd>
        <dt>Installed by the updater</dt>
        <dd>{info.installed ?? "Nothing yet"}</dd>
        <dt>Last start</dt>
        <dd>{info.lastCheck ? <><time dateTime={info.lastCheck.at}>{info.lastCheck.at.slice(0, 16).replace("T", " ")} UTC</time>: {info.lastCheck.result}</> : "No record"}</dd>
        <dt>Failed releases</dt>
        <dd>{info.failed.join(", ") || "None"}</dd>
        {info.held.length > 0 && (
          <>
            <dt>Rolled back, tried again later</dt>
            <dd>{info.held.map((hold) => `${hold.tag} after ${hold.until.slice(0, 16).replace("T", " ")} UTC`).join(", ")}</dd>
          </>
        )}
      </dl>
      {info.attention && <p className="admin-warn">Needs attention: {info.attention}</p>}
      <p className="muted">The check here asks GitHub for the version, the tag signature against the release key and whether the commit is on main, at most every ten minutes. It downloads nothing. The download, the file check and npm audit run at the restart.</p>
      {!info.started && <p className="admin-warn">This start did not go through the updater (no recent record in .update/state.json), so the button would only restart the site. Change the startup line first, as docs/deployment.md says.</p>}
      <button ref={opener} type="button" className="btn" aria-expanded={open} aria-controls="restart-confirm" onClick={() => (open ? close() : setOpen(true))}>
        Restart and update
      </button>
      {open && (
        <form id="restart-confirm" method="post" className="admin-form admin-confirm" onSubmit={restart} aria-describedby="restart-what">
          <p id="restart-what">The site goes down for a few minutes while the restart checks, installs and builds a newer release, or only starts again if there is none. It comes back only if crash detection is on in the panel. You will need to sign in again.</p>
          {totp ? (
            <label>
              Code from your authenticator app
              <input className="input" name="secret" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required autoFocus />
            </label>
          ) : (
            <label>
              Password
              <input className="input" type="password" name="secret" autoComplete="current-password" maxLength={1024} required autoFocus />
            </label>
          )}
          <div className="admin-row">
            <button type="submit" className="btn btn-primary" disabled={busy}>Restart now</button>
            <button type="button" className="btn" onClick={close}>Cancel</button>
          </div>
        </form>
      )}
      <p role="status" className="admin-note">{message}</p>
    </div>
  )
}

function Security({ csrf, attempts, update, totp }: { csrf: string; attempts: Attempt[]; update: UpdateInfo; totp: boolean }) {
  const [message, setMessage] = useState("")
  async function everywhere() {
    if (!confirm("Sign out every browser, this one included?")) return
    const res = await fetch("/admin/session?everywhere", { method: "DELETE", headers: { "x-csrf-token": csrf } }).catch(() => null)
    if (res?.ok || res?.status === 401) location.reload()
    else setMessage("That did not work.")
  }
  return (
    <section className="admin-panel admin-wide" aria-labelledby="p-security">
      <h2 id="p-security">Security</h2>
      <p className="muted">Sign in attempts since the server last started, newest first (at most 50, without those the limit refused). Reload the page to update.</p>
      {attempts.length ? (
        <div className="admin-table" tabIndex={0} role="region" aria-label="Sign in attempts">
          <table>
            <thead><tr><th scope="col">Time (UTC)</th><th scope="col">Outcome</th><th scope="col">Client address</th></tr></thead>
            <tbody>
              {attempts.map((a, i) => (
                <tr key={i}>
                  <td><time dateTime={a.at}>{a.at.slice(0, 19).replace("T", " ")}</time></td>
                  <td>{OUTCOME[a.outcome]}</td>
                  <td>{a.client}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No attempts yet.</p>
      )}
      <div className="admin-row">
        <button type="button" className="btn" onClick={everywhere}>Sign out everywhere</button>
        {/* A plain form post, so the browser saves the archive straight to disk. */}
        <form method="post" action="/admin/backup">
          <input type="hidden" name="csrf" value={csrf} />
          <button type="submit" className="btn">Download a backup</button>
        </form>
      </div>
      <p className="muted">The backup is one .tar.gz with every photo, the album index, these settings and the posts. Windows opens it in File Explorer.</p>
      <p role="status" className="admin-note">{message}</p>
      <Update csrf={csrf} info={update} totp={totp} />
    </section>
  )
}

export function Panels({ csrf, saved, shown, posts, attempts, update, totp }: { csrf: string; saved: Settings; shown: SiteSettings; posts: Post[]; attempts: Attempt[]; update: UpdateInfo; totp: boolean }) {
  return (
    <div className="admin-panels">
      <Status csrf={csrf} shown={shown} />
      <Announcement csrf={csrf} saved={saved.announcement} />
      <Music csrf={csrf} shown={shown} />
      <Writing csrf={csrf} initial={posts} />
      <Security csrf={csrf} attempts={attempts} update={update} totp={totp} />
    </div>
  )
}
