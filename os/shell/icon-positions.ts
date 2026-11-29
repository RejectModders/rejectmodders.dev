// Where the visitor dragged the desktop icons: an offset from each icon's
// place in the grid, kept in this browser.
import { load, save, STORAGE } from "../storage"

type Offsets = Record<string, [number, number]>

export const ICONS = ".icons [data-item]"

const key = (item: Element) => item.querySelector("a")?.getAttribute("href") ?? ""

const read = () => (load(STORAGE.icons) ?? {}) as Offsets

/** Shifts one icon, kept on screen above the taskbar. Returns what was applied. */
function shift(item: HTMLElement, x: number, y: number): [number, number] {
  const [oldX, oldY] = (item.dataset.at ?? "0,0").split(",").map(Number)
  const r = item.getBoundingClientRect()
  const clamp = (v: number, low: number, high: number) => Math.round(Math.max(low, Math.min(high, v)))
  const at: [number, number] = [
    clamp(x, oldX - r.left, oldX + window.innerWidth - r.right),
    clamp(y, oldY - r.top, oldY + window.innerHeight - 40 - r.bottom),
  ]
  item.style.translate = `${at[0]}px ${at[1]}px`
  item.dataset.at = at.join(",")
  return at
}

/** Moves a group by a distance from their saved places; keep writes it down. */
export function moveIcons(group: HTMLElement[], dx: number, dy: number, keep: boolean) {
  const saved = read()
  for (const item of group) {
    const [x, y] = saved[key(item)] ?? [0, 0]
    const at = shift(item, x + dx, y + dy)
    if (keep) saved[key(item)] = at
  }
  if (keep) save(STORAGE.icons, saved)
}

/** Puts every icon where it was last left. */
export function placeIcons() {
  const saved = read()
  document.querySelectorAll<HTMLElement>(ICONS).forEach((item) => {
    const [x, y] = saved[key(item)] ?? [0, 0]
    shift(item, Number(x) || 0, Number(y) || 0)
  })
}

export function resetIcons() {
  save(STORAGE.icons, null)
  placeIcons()
}
