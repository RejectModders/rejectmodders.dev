"use client"

import { useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { Icon } from "../icons"
import { Menu, type MenuItem } from "../menu"
import { getState, paneOf, useOs, wm, type Rect, type Win } from "./store"

const MIN_W = 320
const MIN_H = 200
const STATUS_H = 40
type Snap = "left" | "right" | "max" | null

function measure(el: HTMLElement): Rect {
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }
}

const clampRect = (r: Rect): Rect => {
  const vw = window.innerWidth
  const vh = window.innerHeight - STATUS_H
  const w = Math.max(MIN_W, Math.min(r.w, vw))
  const h = Math.max(MIN_H, Math.min(r.h, vh))
  return { w, h, x: Math.round(Math.max(48 - w, Math.min(r.x, vw - 48))), y: Math.round(Math.max(0, Math.min(r.y, vh - 32))) }
}

/** Window chrome around server rendered content. Used for the first paint and by the Shell. */
export function WindowFrame({ win, focused, z, children }: { win: Win; focused: boolean; z: number; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const layout = useOs((s) => s.layout)
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)
  const [snap, setSnap] = useState<Snap>(null)
  const [kbd, setKbd] = useState<"move" | "resize" | null>(null)
  const kbdStart = useRef<Rect | null>(null)
  const desktop = layout === "desktop"
  const pane = useOs((s) => (s.layout === "tablet" ? paneOf(s, win.href) : undefined))

  // Until it has been placed, a window takes the app's preferred size.
  const preferred = win.size && {
    "--win-w": `min(${win.size[0]}px, calc(100% - 148px))`,
    "--win-h": `min(${win.size[1]}px, calc(100% - 40px))`,
  }
  const style = win.rect && win.mode === "normal" && desktop
    ? { left: win.rect.x, top: win.rect.y, width: win.rect.w, height: win.rect.h, zIndex: z }
    : { ...preferred, zIndex: z } as React.CSSProperties

  function raise() {
    const top = getState().stack.at(-1)
    if (top !== win.href) wm.focus(win.href, { moveFocus: false })
  }

  // Dragging writes a transform once per frame and commits on release.
  function startDrag(e: React.PointerEvent) {
    const el = ref.current
    if (!el || !desktop || e.button !== 0 || (e.target as Element).closest("button, a")) return
    e.preventDefault()
    const bar = e.currentTarget as HTMLElement
    bar.setPointerCapture(e.pointerId)
    let start = measure(el)
    const sx = e.clientX
    const sy = e.clientY
    let dx = 0
    let dy = 0
    let frame = 0
    let hint: Snap = null
    let detached = win.mode === "normal"
    const move = (ev: PointerEvent) => {
      dx = ev.clientX - sx
      dy = ev.clientY - sy
      if (!detached && Math.hypot(dx, dy) > 6) {
        // Pulling a snapped or maximised window restores its size under the pointer.
        const w = win.rect?.w ?? Math.min(win.size?.[0] ?? 860, window.innerWidth - 160)
        const h = win.rect?.h ?? Math.min(win.size?.[1] ?? 660, window.innerHeight - 104)
        start = { w, h, x: sx - w / 2, y: 0 }
        wm.setRect(win.href, clampRect({ ...start, x: start.x + dx, y: start.y + dy }))
        detached = true
      }
      hint = ev.clientX <= 4 ? "left" : ev.clientX >= window.innerWidth - 5 ? "right" : ev.clientY <= 4 ? "max" : null
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (detached) el.style.transform = `translate(${dx}px, ${dy}px)`
        setSnap(hint)
      })
    }
    const up = () => {
      cancelAnimationFrame(frame)
      bar.removeEventListener("pointermove", move)
      bar.removeEventListener("pointerup", up)
      bar.removeEventListener("pointercancel", up)
      el.style.transform = ""
      setSnap(null)
      if (hint) wm.setMode(win.href, hint)
      else if (detached && (dx || dy)) wm.setRect(win.href, clampRect({ ...start, x: start.x + dx, y: start.y + dy }))
    }
    bar.addEventListener("pointermove", move)
    bar.addEventListener("pointerup", up)
    bar.addEventListener("pointercancel", up)
  }

  function startResize(e: React.PointerEvent, edge: "e" | "s" | "se") {
    const el = ref.current
    if (!el || !desktop || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    const handle = e.currentTarget as HTMLElement
    handle.setPointerCapture(e.pointerId)
    const start = measure(el)
    const sx = e.clientX
    const sy = e.clientY
    let next = start
    let frame = 0
    const move = (ev: PointerEvent) => {
      next = clampRect({
        ...start,
        w: edge === "s" ? start.w : start.w + ev.clientX - sx,
        h: edge === "e" ? start.h : start.h + ev.clientY - sy,
      })
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        el.style.width = `${next.w}px`
        el.style.height = `${next.h}px`
      })
    }
    const up = () => {
      cancelAnimationFrame(frame)
      handle.removeEventListener("pointermove", move)
      handle.removeEventListener("pointerup", up)
      handle.removeEventListener("pointercancel", up)
      wm.setRect(win.href, next)
    }
    handle.addEventListener("pointermove", move)
    handle.addEventListener("pointerup", up)
    handle.addEventListener("pointercancel", up)
  }

  // Move and Resize from the window menu: arrow keys, Enter keeps, Escape undoes.
  function startKeyboard(kind: "move" | "resize") {
    const el = ref.current
    if (!el) return
    const rect = measure(el)
    kbdStart.current = rect
    wm.setRect(win.href, rect)
    setKbd(kind)
    wm.announce(`${kind === "move" ? "Move" : "Resize"} ${win.name} with the arrow keys. Enter to finish, Escape to cancel.`)
    requestAnimationFrame(() => el.focus())
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (!kbd || !win.rect) return
    const step = e.shiftKey ? 64 : 16
    const r = { ...win.rect }
    const keys: Record<string, () => void> = kbd === "move"
      ? { ArrowLeft: () => (r.x -= step), ArrowRight: () => (r.x += step), ArrowUp: () => (r.y -= step), ArrowDown: () => (r.y += step) }
      : { ArrowLeft: () => (r.w -= step), ArrowRight: () => (r.w += step), ArrowUp: () => (r.h -= step), ArrowDown: () => (r.h += step) }
    if (keys[e.key]) {
      keys[e.key]()
      wm.setRect(win.href, clampRect(r))
    } else if (e.key === "Enter" || e.key === "Escape") {
      if (e.key === "Escape" && kbdStart.current) wm.setRect(win.href, kbdStart.current)
      setKbd(null)
      wm.announce(e.key === "Enter" ? `${win.name} placed` : "Cancelled")
      menuButton.current?.focus()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  function openMenu(at?: { x: number; y: number }) {
    const b = menuButton.current?.getBoundingClientRect()
    setMenuAt(at ?? { x: b?.left ?? 0, y: b?.bottom ?? 0 })
  }

  const items: MenuItem[] = [
    ...(desktop
      ? [
          { label: "Move", hint: "arrows", onSelect: () => startKeyboard("move") },
          { label: "Resize", hint: "arrows", onSelect: () => startKeyboard("resize") },
          { label: "Snap left", hint: "Alt+Shift+Left", checked: win.mode === "left", onSelect: () => wm.setMode(win.href, "left"), separatorBefore: true },
          { label: "Snap right", hint: "Alt+Shift+Right", checked: win.mode === "right", onSelect: () => wm.setMode(win.href, "right") },
        ]
      : []),
    { label: win.mode === "max" ? "Restore" : "Maximise", hint: "Alt+Shift+Up", onSelect: () => wm.setMode(win.href, "max") },
    { label: "Minimise", hint: "Alt+Shift+Down", onSelect: () => wm.minimise(win.href) },
    { label: "Close", onSelect: () => wm.close(win.href), separatorBefore: true },
  ]

  async function share() {
    const url = new URL(win.href, location.origin).toString()
    try {
      if (navigator.share) await navigator.share({ title: win.docTitle, url })
      else {
        await navigator.clipboard.writeText(url)
        wm.announce("Link copied")
      }
    } catch {
      // The visitor closed the share sheet.
    }
  }

  return (
    <section
      ref={ref}
      className="win"
      aria-label={win.name}
      data-win={win.href}
      data-app={win.app}
      data-mode={win.mode}
      data-focused={focused || undefined}
      data-pane={pane}
      data-kbd={kbd ?? undefined}
      data-placed={(win.rect && win.mode === "normal") || undefined}
      style={style}
      tabIndex={kbd ? -1 : undefined}
      onPointerDownCapture={raise}
      onFocusCapture={raise}
      onKeyDown={onKeyDown}
    >
      <header
        className="win-bar"
        onPointerDown={startDrag}
        onDoubleClick={(e) => !(e.target as Element).closest("button, a") && wm.setMode(win.href, "max")}
        onContextMenu={(e) => {
          if ((e.target as Element).closest("a")) return
          e.preventDefault()
          openMenu(e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : undefined)
        }}
      >
        <button type="button" className="win-btn win-touch win-home" onClick={() => wm.home()}>
          <Icon name="chevron-left" size={20} />
          <span>Home</span>
        </button>
        <button
          ref={menuButton}
          type="button"
          className="win-btn win-desk"
          aria-label={`Window menu for ${win.name}`}
          aria-haspopup="menu"
          aria-expanded={Boolean(menuAt)}
          onClick={() => openMenu()}
        >
          <Icon name={win.icon} size={16} />
        </button>
        <span className="win-title">
          <span className="win-desk">{win.path}</span>
          <span className="win-touch">{win.name}</span>
        </span>
        <span className="win-ctl win-desk">
          <button type="button" className="win-btn" aria-label={`Minimise ${win.name}`} onClick={() => wm.minimise(win.href)}>
            <Icon name="minus" size={16} />
          </button>
          <button type="button" className="win-btn" aria-label={`${win.mode === "max" ? "Restore" : "Maximise"} ${win.name}`} onClick={() => wm.setMode(win.href, "max")}>
            <Icon name={win.mode === "max" ? "restore" : "maximise"} size={16} />
          </button>
          <button type="button" className="win-btn win-close" aria-label={`Close ${win.name}`} onClick={() => wm.close(win.href)}>
            <Icon name="close" size={16} />
          </button>
        </span>
        <span className="win-act win-touch">
          {pane ? (
            <>
              <button type="button" className="win-btn" aria-label={`Show ${win.name} full screen`} onClick={() => wm.full(win.href)}>
                <Icon name="maximise" size={20} />
              </button>
              <button type="button" className="win-btn" aria-label={`Close ${win.name}`} onClick={() => wm.close(win.href)}>
                <Icon name="close" size={20} />
              </button>
            </>
          ) : (
            <>
              {layout === "tablet" && win.app !== "home" && (
                <button type="button" className="win-btn" aria-label={`Open another app beside ${win.name}`} aria-haspopup="dialog" onClick={() => wm.pickSecond(win.href)}>
                  <Icon name="columns" size={20} />
                </button>
              )}
              <button type="button" className="win-btn" aria-label={`Share ${win.name}`} onClick={share}>
                <Icon name="share" size={20} />
              </button>
            </>
          )}
        </span>
      </header>
      <div className="win-body">{children}</div>
      {desktop && win.mode === "normal" && (
        <>
          <div className="win-grip win-grip-e" aria-hidden="true" onPointerDown={(e) => startResize(e, "e")} />
          <div className="win-grip win-grip-s" aria-hidden="true" onPointerDown={(e) => startResize(e, "s")} />
          <div className="win-grip win-grip-se" aria-hidden="true" onPointerDown={(e) => startResize(e, "se")} />
        </>
      )}
      {snap && createPortal(<div className={`snap-hint snap-${snap}`} aria-hidden="true" />, document.getElementById("main") ?? document.body)}
      {menuAt && (
        <Menu label={`${win.name} window`} items={items} at={menuAt} onClose={() => setMenuAt(null)} returnFocus={menuButton} />
      )}
    </section>
  )
}
