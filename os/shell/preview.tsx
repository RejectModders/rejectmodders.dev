"use client"

// The little live picture of a window that appears over its taskbar button: a
// scaled copy of what the window holds, which nothing can reach or click.
import { useLayoutEffect, useRef } from "react"
import { Icon } from "../icons"
import type { Win } from "../wm/store"

const W = 248
const H = 156

export function Preview({ win, anchor }: { win: Win; anchor: HTMLElement }) {
  const box = useRef<HTMLDivElement>(null)
  const screen = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    // The style sheet holds it above the taskbar; only the side needs working out.
    const place = () => {
      const button = anchor.getBoundingClientRect()
      box.current!.style.left = `${Math.max(8, Math.min(button.left, window.innerWidth - box.current!.offsetWidth - 8))}px`
    }
    place()
    const body = document.querySelector<HTMLElement>(`[data-win="${CSS.escape(win.href)}"] .win-body`)
    if (!body) return
    const copy = body.cloneNode(true) as HTMLElement
    // A copied frame would load again, copied ids would clash and a copied
    // radio button would steal the original's tick.
    copy.querySelectorAll("iframe").forEach((frame) => frame.replaceWith(Object.assign(document.createElement("div"), { className: "preview-frame", textContent: "Player" })))
    copy.querySelectorAll("[id], [name], [data-autofocus], [data-play]").forEach((n) => ["id", "name", "data-autofocus", "data-play"].forEach((a) => n.removeAttribute(a)))
    const drawn = body.querySelectorAll("canvas")
    copy.querySelectorAll("canvas").forEach((canvas, i) => canvas.getContext("2d")?.drawImage(drawn[i], 0, 0))
    // A minimised window has no size of its own, so use the one it will return to.
    const width = body.offsetWidth || win.rect?.w || win.size?.[0] || 860
    const height = body.offsetHeight || (win.rect?.h ?? win.size?.[1] ?? 660) - 36
    const scale = Math.min(W / width, H / height)
    Object.assign(copy.style, { width: `${width}px`, height: `${height}px`, transform: `scale(${scale})`, transformOrigin: "top left", overflow: "hidden" })
    const frame = screen.current!
    frame.style.width = `${Math.round(width * scale)}px`
    frame.style.height = `${Math.round(height * scale)}px`
    frame.replaceChildren(copy)
    place()
    return () => frame.replaceChildren()
  }, [win, anchor])

  return (
    <div ref={box} className="preview" aria-hidden="true" inert>
      <p>
        <Icon name={win.icon} size={14} /> {win.name}
        {win.min && " (minimised)"}
      </p>
      {/* The window's own styles apply to the copy through these two names. */}
      <div className="preview-win" data-app={win.app} ref={screen} />
    </div>
  )
}
