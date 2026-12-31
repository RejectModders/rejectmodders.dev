"use client"

import { plural } from "@/lib/plural"
import Link from "next/link"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { useContextMenu } from "../menu"
import { pictures, wallpaperImage } from "../pictures"
import { setPrefs } from "../prefs"
import { deletePicture } from "../trash"
import { wm } from "../wm/store"
import { useAppFocus } from "./app-focus"

// The one picture every visitor starts with.
const AVATAR = { id: "avatar", name: "avatar.png", data: "/avatar.png" }

export default function Pictures() {
  const drawings = pictures.use()
  const all = [...drawings, AVATAR]
  const [open, setOpen] = useState<string | null>(null)
  const [actual, setActual] = useState(false)
  const [status, setStatus] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLUListElement>(null)
  const viewer = useRef<HTMLDivElement>(null)
  const [menu, openMenu] = useContextMenu("Picture")
  useAppFocus(root)

  const at = all.findIndex((p) => p.id === open)
  const shown = at >= 0 ? all[at] : null
  const viewing = Boolean(shown)
  useEffect(() => {
    if (viewing) viewer.current?.focus()
  }, [viewing])
  const step = (by: number) => {
    setOpen(all[(at + by + all.length) % all.length].id)
    setStatus("")
  }

  function show(id: string) {
    setOpen(id)
    setActual(false)
    setStatus("")
  }

  function back() {
    const from = at
    setOpen(null)
    requestAnimationFrame(() => grid.current?.querySelectorAll("button")[from]?.focus())
  }

  function wallpaper(data: string) {
    if (!wallpaperImage.set(data)) return setStatus("The browser has no room left for a wallpaper.")
    setPrefs({ wallpaper: "picture" })
    setStatus("Set as your wallpaper.")
    wm.announce("Wallpaper changed")
  }

  function remove(id: string) {
    const wrong = deletePicture(id)
    setStatus(wrong ?? "")
    if (wrong) return
    setOpen(null)
    wm.announce("Picture moved to the Trash")
    requestAnimationFrame(() => grid.current?.querySelector("button")?.focus())
  }

  const download = (p: { name: string; data: string }) => Object.assign(document.createElement("a"), { href: p.data, download: p.name }).click()

  function keys(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === "ArrowRight") step(1)
    else if (e.key === "ArrowLeft") step(-1)
    else if (e.key === "Escape") back()
    else return
    e.preventDefault()
  }

  return (
    <div ref={root} className="pictures">
      {shown ? (
        <div ref={viewer} className="pane-main" tabIndex={-1} data-play onKeyDown={keys}>
          <div className="pane-bar">
            <button type="button" className="btn" onClick={back}>All pictures</button>
            <button type="button" className="btn" onClick={() => step(-1)}>Previous</button>
            <button type="button" className="btn" onClick={() => step(1)}>Next</button>
            <button type="button" className="btn" aria-pressed={actual} onClick={() => setActual((a) => !a)}>Actual size</button>
            <button type="button" className="btn" onClick={() => download(shown)}>Download</button>
            {shown.id !== AVATAR.id && (
              <>
                <button type="button" className="btn" onClick={() => wallpaper(shown.data)}>Set as wallpaper</button>
                <button type="button" className="btn" onClick={() => remove(shown.id)}>Move to Trash</button>
              </>
            )}
          </div>
          <div className="viewer-stage" data-actual={actual || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element -- drawings are held as data, which the optimiser cannot take */}
            <img src={shown.data} alt={shown.id === AVATAR.id ? "Liam Henry's avatar" : `Your drawing ${shown.name}`} />
          </div>
          <p className="pane-note" role="status">{status || `${shown.name}, ${at + 1} of ${all.length}`}</p>
        </div>
      ) : (
        <div className="pane-main">
          <div className="pane-bar">
            <Link href="/paint" className="btn" prefetch={false}>Draw something</Link>
            <Link href="/trash" className="btn" prefetch={false}>Trash</Link>
          </div>
          <ul ref={grid} className="gallery" aria-label="Pictures">
            {all.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  data-play={i === 0 || undefined}
                  onClick={() => show(p.id)}
                  onContextMenu={(e) =>
                    openMenu(e, [
                      { label: "Open", onSelect: () => show(p.id) },
                      { label: "Download", onSelect: () => download(p) },
                      ...(p.id === AVATAR.id
                        ? []
                        : [
                            { label: "Set as wallpaper", onSelect: () => wallpaper(p.data) },
                            { label: "Move to Trash", onSelect: () => remove(p.id), separatorBefore: true },
                          ]),
                    ])
                  }
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.data} alt="" />
                  {p.name}
                </button>
              </li>
            ))}
          </ul>
          <p className="pane-note" role="status">{status || (drawings.length ? `${plural(drawings.length, "drawing")}, kept in this browser.` : "Drawings you save in Paint appear here.")}</p>
        </div>
      )}
      {menu}
    </div>
  )
}
