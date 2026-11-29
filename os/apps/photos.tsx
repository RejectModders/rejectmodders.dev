"use client"

// An album: the server renders the grid with real alt text, and every photo
// links to its full size file, so it works without JavaScript. With the
// shell running, a photo opens in a full screen viewer with the keyboard,
// swipes, a slideshow and "Set as wallpaper".
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react"
import { photoUrl } from "@/lib/gallery/urls"
import { wallpaperImage } from "../pictures"
import { setPrefs } from "../prefs"
import { wm } from "../wm/store"
import "./photos.css"

interface AlbumPhoto {
  id: string
  name: string
  caption: string
  width: number
  height: number
}

const SLIDE_MS = 5000

export function PhotoAlbum({ album, photos }: { album: string; photos: AlbumPhoto[] }) {
  const [at, setAt] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const [status, setStatus] = useState("")
  const dialog = useRef<HTMLDialogElement>(null)
  const grid = useRef<HTMLUListElement>(null)
  const touch = useRef<number | null>(null)
  const count = photos.length
  const shown = at === null ? null : photos[at]

  useEffect(() => {
    if (at !== null && dialog.current && !dialog.current.open) dialog.current.showModal()
  }, [at])

  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setAt((a) => (a === null ? a : (a + 1) % count)), SLIDE_MS)
    return () => clearInterval(id)
  }, [playing, count])

  const go = (to: number) => {
    setAt(((to % count) + count) % count)
    setStatus("")
  }
  const step = (by: number) => at !== null && go(at + by)

  function open(e: MouseEvent, i: number) {
    // A modified click still opens the file itself, in a new tab or for saving.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    go(i)
  }

  function closed() {
    const from = at
    setAt(null)
    setPlaying(false)
    if (from !== null) grid.current?.querySelectorAll("a")[from]?.focus()
  }

  function wallpaper(id: string) {
    if (!wallpaperImage.set(photoUrl(id))) return setStatus("The browser would not keep the wallpaper.")
    setPrefs({ wallpaper: "picture" })
    setStatus("Set as your wallpaper.")
    wm.announce("Wallpaper changed")
  }

  function keys(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === "ArrowRight") step(1)
    else if (e.key === "ArrowLeft") step(-1)
    else if (e.key === "Home") go(0)
    else if (e.key === "End") go(count - 1)
    else if (e.key === "s") setPlaying((p) => !p)
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <>
      <ul ref={grid} className="photo-grid" aria-label={`Photos in ${album}`}>
        {photos.map((p, i) => (
          <li key={p.id}>
            <a href={photoUrl(p.id)} onClick={(e) => open(e, i)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- the image optimiser is off on this site */}
              <img src={photoUrl(p.id, true)} alt={p.caption || p.name} width={p.width} height={p.height} loading={i < 8 ? "eager" : "lazy"} />
              <span>{p.name}</span>
            </a>
          </li>
        ))}
      </ul>
      <dialog
        ref={dialog}
        className="photo-viewer"
        aria-label={shown ? `${shown.name}, ${(at ?? 0) + 1} of ${count}` : album}
        onClose={closed}
        onKeyDown={keys}
        onTouchStart={(e) => (touch.current = e.touches[0]?.clientX ?? null)}
        onTouchEnd={(e) => {
          const from = touch.current
          const to = e.changedTouches[0]?.clientX
          touch.current = null
          if (from !== null && to !== undefined && Math.abs(to - from) > 50) step(to < from ? 1 : -1)
        }}
      >
        {shown && (
          <>
            <div className="photo-bar">
              <span className="photo-count">
                {(at ?? 0) + 1} of {count}
              </span>
              <button type="button" className="btn" onClick={() => step(-1)}>Previous</button>
              <button type="button" className="btn" onClick={() => step(1)}>Next</button>
              <button type="button" className="btn" aria-pressed={playing} onClick={() => setPlaying((p) => !p)}>Slideshow</button>
              <button type="button" className="btn" onClick={() => wallpaper(shown.id)}>Set as wallpaper</button>
              <button type="button" className="btn" onClick={() => dialog.current?.close()} autoFocus>Close</button>
            </div>
            <figure>
              {/* eslint-disable-next-line @next/next/no-img-element -- the image optimiser is off on this site */}
              <img src={photoUrl(shown.id)} alt={shown.caption || shown.name} width={shown.width} height={shown.height} />
              <figcaption>
                <strong>{shown.name}</strong>
                {shown.caption && <span>{shown.caption}</span>}
              </figcaption>
            </figure>
            <p className="photo-status" role="status">{status}</p>
          </>
        )}
      </dialog>
    </>
  )
}
