"use client"

import { plural } from "@/lib/plural"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useRef, useState, type FormEvent, type ReactNode } from "react"
import type { GalleryIndex } from "@/lib/gallery/store"
import { coverOf, photoUrl } from "@/lib/gallery/urls"

const IMAGE_TYPES = "image/jpeg,image/png,image/webp,image/avif"

export function SignIn({ totp }: { totp: boolean }) {
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const password = useRef<HTMLInputElement>(null)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const data = new FormData(e.currentTarget)
    setBusy(true)
    setError("")
    const res = await fetch("/admin/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password: data.get("password"), code: data.get("code") ?? undefined }),
    }).catch(() => null)
    if (res?.ok) return location.reload()
    const body = await res?.json().catch(() => null)
    setBusy(false)
    setError(body?.error ?? "The server could not be reached.")
    if (password.current) {
      password.current.value = ""
      password.current.focus()
    }
  }

  return (
    <section className="admin-card" aria-labelledby="signin">
      <h1 id="signin">Administrator</h1>
      <p className="muted">Sign in as the owner of this site.</p>
      {/* method="post" so the password can never end up in an address, even before scripts load */}
      <form method="post" action="/admin/session" onSubmit={submit} className="admin-form">
        <label>
          Password
          <input ref={password} className="input" type="password" name="password" autoComplete="current-password" required maxLength={1024} autoFocus />
        </label>
        {totp && (
          <label>
            Code from your authenticator app
            <input className="input" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
          </label>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>Sign in</button>
        <p role="alert" className="admin-error">{error}</p>
      </form>
      <Link href="/" prefetch={false}>Back to the desktop</Link>
    </section>
  )
}

type Answer = { index?: GalleryIndex; error?: string; added?: number; failed?: { file: string; error: string }[] }

const swap = (ids: string[], i: number, by: number) => {
  const next = [...ids]
  ;[next[i], next[i + by]] = [next[i + by], next[i]]
  return next
}

export function Admin({ csrf, initial, children }: { csrf: string; initial: GalleryIndex; children?: ReactNode }) {
  const [index, setIndex] = useState(initial)
  const [selected, setSelected] = useState(initial.albums[0]?.id ?? "")
  const [status, setStatus] = useState("")
  const [busy, setBusy] = useState(false)
  const router = useRouter()
  const album = index.albums.find((a) => a.id === selected)

  async function send(url: string, init: RequestInit): Promise<{ ok: boolean; body: Answer }> {
    const res = await fetch(url, { ...init, headers: { ...init.headers, "x-csrf-token": csrf } }).catch(() => null)
    if (!res) return { ok: false, body: { error: "The server could not be reached." } }
    if (res.status === 401) location.reload()
    const body: Answer = await res.json().catch(() => ({}))
    if (body.index) setIndex(body.index)
    return { ok: res.ok, body }
  }

  async function edit(change: Record<string, unknown>, done: string) {
    setBusy(true)
    const { ok, body } = await send("/admin/gallery", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) })
    setBusy(false)
    setStatus(ok ? done : body.error ?? "That did not work.")
    return ok ? body.index : undefined
  }

  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const name = String(new FormData(form).get("name") ?? "")
    const next = await edit({ op: "create-album", name }, `Album "${name}" created.`)
    if (next) {
      form.reset()
      setSelected(next.albums[next.albums.length - 1].id)
    }
  }

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!album) return
    const form = e.currentTarget
    const files = [...((form.elements.namedItem("files") as HTMLInputElement).files ?? [])]
    if (!files.length) return setStatus("Choose one or more photos first.")
    setBusy(true)
    let added = 0
    const problems: string[] = []
    // One request per photo keeps each one far below any proxy's body limit.
    for (const [i, file] of files.entries()) {
      setStatus(`Uploading ${i + 1} of ${files.length}: ${file.name}`)
      const data = new FormData()
      data.append("album", album.id)
      data.append("files", file)
      const { body } = await send("/admin/upload", { method: "POST", body: data })
      added += body.added ?? 0
      if (body.failed?.length) problems.push(...body.failed.map((f) => `${f.file}: ${f.error}`))
      else if (body.error) problems.push(`${file.name}: ${body.error}`)
    }
    setBusy(false)
    form.reset()
    setStatus(`${added === 1 ? "1 photo" : `${added} photos`} added.${problems.length ? ` Not added: ${problems.join("; ")}` : ""}`)
  }

  async function signOut() {
    await send("/admin/session", { method: "DELETE" })
    router.push("/")
  }

  const albumIds = index.albums.map((a) => a.id)
  const cover = album && coverOf(album)
  const others = index.albums.filter((a) => a !== album)

  return (
    <div className="admin-page">
      <header className="admin-head">
        <h1>Administrator</h1>
        <Link href="/photos" className="btn" prefetch={false}>Open Photos</Link>
        <button type="button" className="btn" onClick={signOut}>Sign out</button>
      </header>
      <p className="admin-status" role="status">{status}</p>

      <div className="admin-cols">
        <section aria-labelledby="albums">
          <h2 id="albums">Albums</h2>
          <form onSubmit={create} className="admin-row">
            <label className="sr-only" htmlFor="new-album">New album name</label>
            <input id="new-album" className="input" name="name" placeholder="New album name" maxLength={120} required />
            <button type="submit" className="btn btn-primary" disabled={busy}>Create album</button>
          </form>
          {index.albums.length ? (
            <ol className="admin-list">
              {index.albums.map((a, i) => (
                <li key={a.id} aria-current={a.id === selected || undefined}>
                  <button type="button" className="admin-pick" onClick={() => setSelected(a.id)}>
                    {a.name} <span className="muted">({a.photos.length})</span>
                  </button>
                  <button type="button" className="btn" aria-label={`Move ${a.name} up`} disabled={busy || i === 0} onClick={() => edit({ op: "order-albums", ids: swap(albumIds, i, -1) }, "Albums reordered.")}>Up</button>
                  <button type="button" className="btn" aria-label={`Move ${a.name} down`} disabled={busy || i === albumIds.length - 1} onClick={() => edit({ op: "order-albums", ids: swap(albumIds, i, 1) }, "Albums reordered.")}>Down</button>
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">No albums yet. Create one, then add photos to it.</p>
          )}
        </section>

        {album && (
          <section aria-labelledby="album" key={album.id}>
            <h2 id="album">{album.name}</h2>
            <p className="muted">
              Public address: <Link href={`/photos/${album.slug}`} prefetch={false}>/photos/{album.slug}</Link>{album.photos.length ? "" : " (shown once it has a photo)"}
            </p>
            <form
              className="admin-row"
              onSubmit={(e) => {
                e.preventDefault()
                edit({ op: "rename-album", album: album.id, name: new FormData(e.currentTarget).get("name") }, "Album renamed.")
              }}
            >
              <label className="sr-only" htmlFor="album-name">Album name</label>
              <input id="album-name" className="input" name="name" defaultValue={album.name} maxLength={120} required />
              <button type="submit" className="btn" disabled={busy}>Rename</button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => {
                  if (!confirm(`Delete the album "${album.name}" and its ${plural(album.photos.length, "photo")}? This cannot be undone.`)) return
                  edit({ op: "delete-album", album: album.id }, "Album deleted.").then((next) => next && setSelected(next.albums[0]?.id ?? ""))
                }}
              >
                Delete album
              </button>
            </form>
            <form className="admin-row admin-upload" onSubmit={upload}>
              <label htmlFor="files">Add photos (JPEG, PNG, WebP or AVIF, up to 20 MB each)</label>
              <input id="files" name="files" type="file" accept={IMAGE_TYPES} multiple required />
              <button type="submit" className="btn btn-primary" disabled={busy}>Upload</button>
            </form>
            <ol className="admin-photos">
              {album.photos.map((p, i) => (
                <li key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- the image optimiser is off on this site */}
                  <img src={photoUrl(p.id, true)} alt="" width={p.width} height={p.height} />
                  <form
                    className="admin-form"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const data = new FormData(e.currentTarget)
                      edit({ op: "edit-photo", album: album.id, photo: p.id, name: data.get("name"), caption: data.get("caption") }, "Photo saved.")
                    }}
                  >
                    <label>
                      Name
                      <input className="input" name="name" defaultValue={p.name} maxLength={120} required />
                    </label>
                    <label>
                      Caption, also read out as the alt text
                      <textarea className="input" name="caption" defaultValue={p.caption} maxLength={500} rows={2} />
                    </label>
                    <div className="admin-row">
                      <button type="submit" className="btn" disabled={busy}>Save</button>
                      <button type="button" className="btn" aria-label={`Move ${p.name} earlier`} disabled={busy || i === 0} onClick={() => edit({ op: "order-photos", album: album.id, ids: swap(album.photos.map((x) => x.id), i, -1) }, "Photos reordered.")}>Earlier</button>
                      <button type="button" className="btn" aria-label={`Move ${p.name} later`} disabled={busy || i === album.photos.length - 1} onClick={() => edit({ op: "order-photos", album: album.id, ids: swap(album.photos.map((x) => x.id), i, 1) }, "Photos reordered.")}>Later</button>
                      <button type="button" className="btn" aria-pressed={p === cover} disabled={busy || p === cover} onClick={() => edit({ op: "set-cover", album: album.id, photo: p.id }, "Cover chosen.")}>
                        {p === cover ? "Cover" : "Make cover"}
                      </button>
                      <button
                        type="button"
                        className="btn"
                        disabled={busy}
                        onClick={() => confirm(`Delete "${p.name}"? This cannot be undone.`) && edit({ op: "delete-photo", album: album.id, photo: p.id }, "Photo deleted.")}
                      >
                        Delete
                      </button>
                    </div>
                    {others.length > 0 && (
                      <div className="admin-row">
                        <label className="sr-only" htmlFor={`move-${p.id}`}>Move {p.name} to album</label>
                        <select id={`move-${p.id}`} className="input" defaultValue={others[0].id}>
                          {others.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                        </select>
                        <button
                          type="button"
                          className="btn"
                          disabled={busy}
                          onClick={() => {
                            const to = (document.getElementById(`move-${p.id}`) as HTMLSelectElement).value
                            edit({ op: "move-photo", album: album.id, photo: p.id, to }, `Moved to ${others.find((a) => a.id === to)?.name}.`)
                          }}
                        >
                          Move
                        </button>
                      </div>
                    )}
                  </form>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
      {children}
    </div>
  )
}
