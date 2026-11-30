"use client"

// The phone and tablet controls that need script: the page dots and arrow keys
// for the home screens, the search button, and the home bar under an open app.
// The swiping itself is CSS scroll snap; the desktop never shows any of this.
import { useCallback, useEffect, useRef, useState } from "react"
import { Icon } from "../icons"
import { prefersReducedMotion } from "../prefs"
import { useOs, wm } from "../wm/store"
import { HOME_PAGES } from "./home-pages"

const names = Object.values(HOME_PAGES)
const pages = () => [...document.querySelectorAll<HTMLElement>(".home-page")]

export function HomeBar() {
  const touch = useOs((s) => s.layout !== "desktop")
  const [page, setPage] = useState(0)
  const current = useRef(0)

  /** The page in view. The others are inert, so focus cannot wander off screen. */
  const mark = useCallback((index: number) => {
    current.current = index
    pages().forEach((p, i) => {
      p.inert = i !== index
      p.toggleAttribute("data-current", i === index)
    })
    setPage(index)
  }, [])

  const go = useCallback((index: number) => {
    const target = pages()[index]
    if (!target) return
    mark(index)
    target.parentElement!.scrollTo({ left: target.offsetLeft - pages()[0].offsetLeft, behavior: prefersReducedMotion() ? "instant" : "smooth" })
  }, [mark])

  useEffect(() => {
    if (!touch) return
    const all = pages()
    // A swipe, or anything else that scrolls, is followed here.
    const seen = new IntersectionObserver(
      (entries) => entries.forEach((e) => e.intersectionRatio >= 0.6 && mark(all.indexOf(e.target as HTMLElement))),
      { root: all[0]?.parentElement, threshold: 0.6 },
    )
    all.forEach((p) => seen.observe(p))
    const onKey = (e: KeyboardEvent) => {
      const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0
      if (!step || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
      if ((e.target as Element).closest?.("input, textarea, select, dialog, [popover], [contenteditable]")) return
      if (document.querySelector('.win[data-focused]:not([data-app="home"])')) return
      const next = current.current + step
      if (!all[next]) return
      e.preventDefault()
      const within = all.some((p) => p.contains(document.activeElement))
      go(next)
      if (within) all[next].focus({ preventScroll: true })
    }
    window.addEventListener("keydown", onKey)
    return () => {
      seen.disconnect()
      window.removeEventListener("keydown", onKey)
      all.forEach((p) => (p.inert = false))
    }
  }, [touch, mark, go])

  return (
    <>
      <div className="homebar">
        <div className="dots" role="group" aria-label="Home screens">
          {names.map((name, i) => (
            <button key={name} type="button" aria-label={`Screen ${i + 1}, ${name}`} aria-current={i === page ? "true" : undefined} onClick={() => go(i)} />
          ))}
        </div>
        <button type="button" className="home-search" onClick={() => wm.setLauncher(true)}>
          <Icon name="search" size={14} />
          Search
        </button>
      </div>
      <div className="go-home">
        <button type="button" aria-label="Go to the home screen" onClick={() => wm.home()} />
      </div>
    </>
  )
}
