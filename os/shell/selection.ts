"use client"

// Desktop style selection for the desktop icons and the Files list: a single
// mouse click selects, a double click or Enter opens, and dragging on empty
// space draws a rectangle. Touch and keyboard keep ordinary link behaviour,
// and every item stays a real link.
import { useEffect, type RefObject } from "react"
import { getPrefs } from "../prefs"
import { getState, wm } from "../wm/store"

let pressedWith = ""
if (typeof window !== "undefined") window.addEventListener("pointerdown", (e) => (pressedWith = e.pointerType), true)

const mouse = () => pressedWith === "mouse" && getState().layout === "desktop"

/** A first mouse click on an item selects it, so nothing else should treat it as opening. */
export const isSelectClick = (e: MouseEvent) =>
  // Settings can make one click open, as on a phone. Ctrl and Shift still select.
  mouse() && e.detail === 1 && (getPrefs().open === "double" || e.ctrlKey || e.metaKey || e.shiftKey) &&
  Boolean((e.target as Element).closest?.("[data-item]"))

export const selectedIn = (area: ParentNode, items: string) => [...area.querySelectorAll<HTMLElement>(`${items}[data-selected]`)]

/** Opens the links of the chosen items, one window after another. */
export function openItems(chosen: Element[]) {
  const links = chosen.flatMap((i) => i.querySelector("a") ?? [])
  if (links.length === 1) return links[0].click()
  const here = links.filter((a) => a.origin === location.origin)
  links.filter((a) => !here.includes(a)).forEach((a) => a.click())
  if (here.length) wm.openAll(here.map((a) => a.pathname))
}

const arrows: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

interface Options {
  /** Selector for the selectable items. */
  items: string
  /** Presses inside these belong to something else. */
  ignore: string
  /** Given when items can be dragged around. */
  move?: (group: HTMLElement[], dx: number, dy: number, keep: boolean) => void
}

export function useSelection(ref: RefObject<HTMLElement | null>, { items, ignore, move }: Options) {
  useEffect(() => {
    const area = ref.current
    if (!area) return
    const all = () => [...area.querySelectorAll<HTMLElement>(items)]
    const selected = () => selectedIn(area, items)
    const choose = (chosen: Set<Element>) => all().forEach((i) => i.toggleAttribute("data-selected", chosen.has(i)))
    const report = () => wm.announce(`${selected().length} selected`)
    const itemOf = (e: Event) => (e.target as Element).closest<HTMLElement>(items)
    let dragged = false
    let stop: (() => void) | null = null

    function down(e: PointerEvent) {
      dragged = false
      if (e.button !== 0 || !mouse() || (e.target as Element).closest(ignore)) return
      const item = itemOf(e)
      const add = e.ctrlKey || e.shiftKey || e.metaKey
      const before = new Set<Element>(selected())
      if (!item) {
        e.preventDefault()
        area!.focus({ preventScroll: true })
        if (!add) choose(new Set())
      }
      const sx = e.clientX
      const sy = e.clientY
      let dx = 0
      let dy = 0
      let box: HTMLElement | null = null
      let group: HTMLElement[] | null = null

      const track = (ev: PointerEvent) => {
        dx = ev.clientX - sx
        dy = ev.clientY - sy
        if (!dragged) {
          if (Math.hypot(dx, dy) < 5) return
          dragged = true
          if (item && move) {
            if (!before.has(item)) choose(new Set(add ? [...before, item] : [item]))
            group = selected()
          } else {
            box = document.createElement("div")
            box.className = "lasso"
            box.setAttribute("aria-hidden", "true")
            area!.append(box)
          }
        }
        if (group) return move!(group, dx, dy, false)
        const left = Math.min(sx, ev.clientX)
        const top = Math.min(sy, ev.clientY)
        const right = Math.max(sx, ev.clientX)
        const bottom = Math.max(sy, ev.clientY)
        Object.assign(box!.style, { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` })
        for (const i of all()) {
          const r = i.getBoundingClientRect()
          const hit = r.width > 0 && r.left < right && r.right > left && r.top < bottom && r.bottom > top
          i.toggleAttribute("data-selected", hit || (add && before.has(i)))
        }
      }
      const finish = (cancelled: boolean) => {
        stop?.()
        box?.remove()
        if (!dragged) return
        if (cancelled) {
          choose(before)
          if (group) move!(group, 0, 0, false)
          return
        }
        if (group) move!(group, dx, dy, true)
        else area!.focus({ preventScroll: true })
        report()
      }
      const up = () => finish(false)
      const lost = () => finish(true)
      const escape = (ev: KeyboardEvent) => {
        if (ev.key !== "Escape") return
        ev.preventDefault()
        ev.stopPropagation()
        finish(true)
      }
      stop = () => {
        stop = null
        window.removeEventListener("pointermove", track)
        window.removeEventListener("pointerup", up)
        window.removeEventListener("pointercancel", lost)
        window.removeEventListener("keydown", escape, true)
      }
      window.addEventListener("pointermove", track)
      window.addEventListener("pointerup", up)
      window.addEventListener("pointercancel", lost)
      window.addEventListener("keydown", escape, true)
    }

    function click(e: MouseEvent) {
      // The click that ends a drag opens nothing. Keyboard clicks have no detail.
      if (dragged && e.detail) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      const item = itemOf(e)
      if (!item || !isSelectClick(e)) return
      e.preventDefault()
      e.stopPropagation()
      if (e.ctrlKey || e.metaKey || e.shiftKey) item.toggleAttribute("data-selected")
      else choose(new Set([item]))
      report()
    }

    // A double click beside the link, such as on the rest of a row, opens too.
    function double(e: MouseEvent) {
      if (mouse() && !(e.target as Element).closest("a")) itemOf(e)?.querySelector("a")?.click()
    }

    function key(e: KeyboardEvent) {
      const item = itemOf(e)
      if (e.target !== area && !item) return
      const chosen = selected()
      const arrow = arrows[e.key]
      if (e.key === "Escape" && chosen.length) choose(new Set())
      else if (e.key === "Enter" && chosen.length && (!item || (chosen.length > 1 && chosen.includes(item)))) openItems(chosen)
      else if (arrow && move && e.ctrlKey && !e.altKey && (chosen.length || item)) {
        const step = e.shiftKey ? 64 : 16
        move(chosen.length ? chosen : [item!], arrow[0] * step, arrow[1] * step, true)
      } else return
      e.preventDefault()
    }

    const noNativeDrag = (e: Event) => itemOf(e) && e.preventDefault()

    area.addEventListener("pointerdown", down)
    area.addEventListener("click", click, true)
    area.addEventListener("dblclick", double)
    area.addEventListener("keydown", key)
    area.addEventListener("dragstart", noNativeDrag)
    return () => {
      stop?.()
      area.removeEventListener("pointerdown", down)
      area.removeEventListener("click", click, true)
      area.removeEventListener("dblclick", double)
      area.removeEventListener("keydown", key)
      area.removeEventListener("dragstart", noNativeDrag)
    }
  }, [ref, items, ignore, move])
}
