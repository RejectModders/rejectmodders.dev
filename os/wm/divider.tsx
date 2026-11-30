"use client"

// The bar between two apps on a tablet. It rests at a third, a half or two
// thirds: drag it, tap it to step through them, or use the arrow keys.
import { useOs, wm } from "./store"

const STOPS = [1 / 3, 1 / 2, 2 / 3]
const WORDS = ["one third", "half", "two thirds"]
const nearest = (ratio: number) => STOPS.reduce((best, s) => (Math.abs(s - ratio) < Math.abs(best - ratio) ? s : best))

export function Divider() {
  const ratio = useOs((s) => s.ratio)
  const at = STOPS.indexOf(nearest(ratio))

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return
    e.preventDefault()
    const bar = e.currentTarget
    const area = bar.parentElement!
    bar.setPointerCapture(e.pointerId)
    bar.focus({ preventScroll: true })
    const from = e.clientX
    let dragged = false
    let next = ratio
    const move = (ev: PointerEvent) => {
      dragged ||= Math.abs(ev.clientX - from) > 6
      if (!dragged) return
      const box = area.getBoundingClientRect()
      next = Math.max(STOPS[0], Math.min((ev.clientX - box.left) / box.width, STOPS[2]))
      area.style.setProperty("--split", String(next))
    }
    const end = (ev: PointerEvent) => {
      bar.removeEventListener("pointermove", move)
      bar.removeEventListener("pointerup", end)
      bar.removeEventListener("pointercancel", end)
      const settled = dragged ? nearest(next) : ev.type === "pointerup" ? STOPS[(at + 1) % STOPS.length] : ratio
      // Written here too: React leaves the property alone when the stop is the one it had.
      area.style.setProperty("--split", String(settled))
      wm.setRatio(settled)
    }
    bar.addEventListener("pointermove", move)
    bar.addEventListener("pointerup", end)
    bar.addEventListener("pointercancel", end)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: STOPS.length - 1, Enter: (at + 1) % STOPS.length }[e.key]
    if (to === undefined) return
    e.preventDefault()
    wm.setRatio(STOPS[Math.max(0, Math.min(to, STOPS.length - 1))])
  }

  return (
    <div
      className="divider"
      role="separator"
      tabIndex={0}
      aria-label="Resize the two apps"
      aria-orientation="vertical"
      aria-valuenow={Math.round(ratio * 100)}
      aria-valuemin={Math.round(STOPS[0] * 100)}
      aria-valuemax={Math.round(STOPS[2] * 100)}
      aria-valuetext={`The left app takes ${WORDS[at]}`}
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    />
  )
}
