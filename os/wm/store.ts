// The window manager's state. One small external store read through
// useSyncExternalStore, so any component can subscribe to the slice it
// needs without a provider.
//
// How a URL becomes a window: every page renders <Window> with its server
// rendered content. That component hands the content node to this store
// (mount) and the Shell renders every stored window. When the router moves
// to another page the old page unmounts, but its node stays here, so the
// window stays open with its scroll and state. The one window left where the
// server drew it (held) joins the others when its page unmounts (release).
// Focus changes rewrite the URL with history.replaceState, which Next's
// router accepts without fetching. A tablet can also show two windows side by
// side: the split names the left and the right one.
import { useSyncExternalStore, type ReactNode } from "react"
import type { IconName } from "../icons"
import { load, PREFIX, save, STORAGE } from "../storage"

export type Mode = "normal" | "max" | "left" | "right"
export type Layout = "desktop" | "tablet" | "phone"
export type Power = "on" | "locked" | "asleep" | "restart" | "off" | "panic"

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface WinMeta {
  href: string
  app: string
  name: string
  path: string
  docTitle: string
  icon: IconName
  /** Preferred window size on the desktop, in pixels. */
  size?: [number, number]
}

export interface Win extends WinMeta {
  node: ReactNode | null
  rect: Rect | null
  mode: Mode
  min: boolean
  /** Process number and opening time, shown by ps and top. */
  pid: number
  since: number
}

interface State {
  wins: Win[]
  /** Hrefs from bottom to top. */
  stack: string[]
  /** The window its own page still draws, which the Shell must not draw again. */
  held: string | null
  /** Tablet only: the windows on the left and right. */
  split: [string, string] | null
  /** The window waiting for a second app to be chosen to go beside it. */
  picking: string | null
  /** Share of the width the left window takes. */
  ratio: number
  ready: boolean
  layout: Layout
  launcher: boolean
  shortcuts: boolean
  power: Power
  announce: string
}

interface Navigator {
  push(href: string): void
  replace(href: string): void
}

const initial: State = {
  wins: [],
  stack: [],
  held: null,
  split: null,
  picking: null,
  ratio: 0.5,
  ready: false,
  layout: "desktop",
  launcher: false,
  shortcuts: false,
  power: "on",
  announce: "",
}

let state = initial
const listeners = new Set<() => void>()
let router: Navigator | null = null
/** The page the router is rendering right now, even if its window is closed. */
let routed: { meta: WinMeta; node: ReactNode } | null = null
let pids = 100
/** Pages still to open after the one loading now. */
let queue: string[] = []
/** Last URL this store wrote itself, so the URL sync can ignore it. */
let written: string | null = null
const openers = new Map<string, Element>()
/** What had focus in a held window as its page left, taking the element with it. */
let departed: Element | null = null

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getState = () => state

export function useOs<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(state),
    () => select(initial),
  )
}

const find = (href: string) => state.wins.find((w) => w.href === href)
const replaceWin = (href: string, patch: Partial<Win>) =>
  state.wins.map((w) => (w.href === href ? { ...w, ...patch } : w))
const raise = (href: string) => [...state.stack.filter((h) => h !== href), href]

/** Top window that is not minimised, ignoring one href. */
function topVisible(except?: string) {
  for (let i = state.stack.length - 1; i >= 0; i--) {
    const w = find(state.stack[i])
    if (w && !w.min && w.href !== except) return w
  }
  return null
}

function announce(message: string) {
  // Clearing first makes a repeated message read again.
  set({ announce: "" })
  requestAnimationFrame(() => set({ announce: message }))
}

function writeUrl(href: string) {
  written = href
  if (location.pathname !== href) history.replaceState(null, "", href)
}

/** Which side of a split a window is on, while the split is what is in front. */
export function paneOf({ split, stack, wins }: State, href: string): "a" | "b" | undefined {
  if (!split?.includes(href) || !split.includes(stack.at(-1)!)) return
  if (!split.every((h) => wins.some((w) => w.href === h && w.node && !w.min))) return
  return split[0] === href ? "a" : "b"
}

/**
 * Keeps the two sides in step with the window coming to the front: a chosen
 * second app goes on the right, any other app takes the place of the side that
 * was in front, and Home ends the split.
 */
function place(href: string, before: string | undefined, fresh = false) {
  if (state.layout === "desktop") return
  const { split, picking } = state
  let next = split
  if (href === "/") next = null
  else if (picking) next = picking === href ? null : [picking, href]
  else if (split && !split.includes(href)) next = before && split.includes(before) ? (split.map((h) => (h === before ? href : h)) as [string, string]) : null
  // The left window comes first in the page too, so Tab goes left to right.
  let wins = state.wins
  if (next) {
    const [a, b] = next
    const at = (h: string) => wins.findIndex((w) => w.href === h)
    if (at(b) >= 0 && at(a) > at(b)) {
      const moved = wins[at(href)]
      const others = wins.filter((w) => w !== moved)
      // Moving a window in the page loses its scrolling and reloads the player's
      // frame. A new one can go anywhere and the one chosen as second may move to
      // the end; otherwise the two trade sides.
      if (fresh && href === a) {
        others.splice(others.findIndex((w) => w.href === b), 0, moved)
        wins = others
      } else if (href === b && moved.app !== "music") wins = [...others, moved]
      else next = [b, a]
    }
  }
  set({ split: next, picking: null, wins })
}

/** On a phone or tablet, Home leads to the home screen: back to the icon that was used, or to the screen itself. */
function focusHome(from?: string) {
  requestAnimationFrame(() => {
    const opener = from ? openers.get(from) : undefined
    const screen = document.querySelector(".home-page[data-current]")
    // Safari focuses what holds a tapped link rather than the link, so the app's icon is also found by its address.
    const used = opener?.isConnected && opener.matches(".icons a, .dock a, .homebar button") ? opener : null
    const target = used ?? (from && screen?.querySelector(`a[href="${CSS.escape(from)}"]`)) ?? screen
    ;(target as HTMLElement | null)?.focus({ preventScroll: true })
  })
}

/** Moves keyboard focus into a window, waiting a few frames for it to draw. */
function focusWindow(href: string, from?: string, tries = 20) {
  if (href === "/" && state.layout !== "desktop") return focusHome(from)
  requestAnimationFrame(() => {
    const frame = document.querySelector(`[data-win="${CSS.escape(href)}"]`)
    // An app may name its own focus target, such as the terminal prompt.
    const target =
      frame?.querySelector<HTMLElement>("[data-autofocus]") ??
      frame?.querySelector<HTMLElement>("h1:not(.sr-only)") ??
      frame?.querySelector<HTMLElement>(".win-body")
    if (!target) {
      if (tries > 0) focusWindow(href, from, tries - 1)
      return
    }
    // Headings and panels need a tabindex to take focus; fields keep their own.
    if (target.tabIndex < 0) target.tabIndex = -1
    target.focus({ preventScroll: true })
  })
}

function cascade([width, height]: [number, number] = [860, 660]): Rect | null {
  if (state.layout !== "desktop") return null
  const vw = window.innerWidth
  const vh = window.innerHeight - 40
  const w = Math.min(width, vw - 160)
  const h = Math.min(height, vh - 64)
  const n = state.wins.filter((x) => !x.min).length % 6
  const x = Math.min(Math.max(120, (vw - w) / 2) + n * 28, vw - w - 8)
  const y = Math.min(Math.max(16, (vh - h) / 2) + n * 28, vh - h - 8)
  return { x: Math.round(x), y: Math.round(y), w, h }
}

const MIN_W = 320
const MIN_H = 200
const STATUS_H = 40

/** The nearest place and size at which a window can still be reached. */
export function clampRect(r: Rect): Rect {
  const vw = window.innerWidth
  const vh = window.innerHeight - STATUS_H
  const w = Math.max(MIN_W, Math.min(r.w, vw))
  const h = Math.max(MIN_H, Math.min(r.h, vh))
  return { w, h, x: Math.round(Math.max(48 - w, Math.min(r.x, vw - 48))), y: Math.round(Math.max(0, Math.min(r.y, vh - 32))) }
}

/** On a phone only Home, the app in front and the music player stay open. */
function prunePhone(keep: string) {
  if (state.layout !== "phone") return
  const wins = state.wins.filter((w) => w.href === keep || w.app === "home" || w.app === "music")
  if (wins.length !== state.wins.length) {
    set({ wins, stack: state.stack.filter((h) => wins.some((w) => w.href === h)), split: null })
  }
}

function open(meta: WinMeta, node: ReactNode) {
  const win: Win = { ...meta, node, rect: state.ready ? cascade(meta.size) : null, mode: "normal", min: false, pid: ++pids, since: Date.now() }
  const before = state.stack.at(-1)
  set({ wins: [...state.wins, win], stack: raise(meta.href) })
  place(meta.href, before, true)
  document.title = meta.docTitle
  prunePhone(meta.href)
  if (state.ready) {
    const active = document.activeElement === document.body ? departed : document.activeElement
    if (active) openers.set(meta.href, active)
    departed = null
    announce(`Opened ${meta.name}`)
    focusWindow(meta.href, before)
  }
}

/** Opens queued pages one after another, pausing while one loads. */
function drain() {
  while (queue.length) {
    const href = queue.shift()!
    const loaded = Boolean(find(href)?.node)
    wm.go(href)
    if (!loaded) return
  }
}

export const wm = {
  setRouter(r: Navigator) {
    router = r
  },

  /** Called by the page's <Window> whenever the router renders it. */
  mount(meta: WinMeta, node: ReactNode, still = false) {
    routed = { meta, node }
    // Only a page that arrived with the site can be left where it is.
    if (still && !state.ready) set({ held: meta.href })
    const existing = find(meta.href)
    if (existing) {
      const wasEmpty = existing.node === null
      set({ wins: replaceWin(meta.href, { ...meta, node }) })
      if (wasEmpty && location.pathname === meta.href) {
        wm.focus(meta.href, { fromUrl: true })
        requestAnimationFrame(drain)
      }
      return
    }
    if (location.pathname === meta.href) {
      open(meta, node)
      requestAnimationFrame(drain)
    }
  },

  /**
   * The held window's page is leaving, so the Shell takes over drawing it,
   * at the same scroll position.
   */
  release(href: string) {
    if (state.held !== href) return
    const body = () => document.querySelector(`[data-win="${CSS.escape(href)}"] .win-body`)
    const old = body()
    const top = old?.scrollTop ?? 0
    const active = document.activeElement
    if (active && old?.closest(".win")?.contains(active)) departed = active
    set({ held: null })
    if (top) requestAnimationFrame(() => body()?.scrollTo({ top, behavior: "instant" }))
  },

  /** The URL changed by a link, Back or Forward. Bring its window forward. */
  syncUrl(pathname: string) {
    if (pathname === written) return
    written = null
    const existing = find(pathname)
    if (existing?.node) wm.focus(pathname, { fromUrl: true })
    else if (!existing && routed?.meta.href === pathname) open(routed.meta, routed.node)
    else router?.replace(pathname)
  },

  focus(href: string, opts: { fromUrl?: boolean; moveFocus?: boolean } = {}) {
    const w = find(href)
    if (!w) return
    if (!w.node) {
      // A window restored from a saved layout loads its page on first use.
      router?.push(href)
      return
    }
    const before = state.stack.at(-1)
    const changed = w.min || before !== href
    // Chosen on a home screen: Home brings focus back to this spot.
    if (state.layout !== "desktop" && before === "/" && href !== "/" && document.activeElement) openers.set(href, document.activeElement)
    set({ wins: w.min ? replaceWin(href, { min: false }) : state.wins, stack: raise(href) })
    place(href, before)
    if (!opts.fromUrl) writeUrl(href)
    document.title = w.docTitle
    prunePhone(href)
    if (changed && opts.moveFocus !== false) focusWindow(href, before)
  },

  close(href: string) {
    const w = find(href)
    if (!w) return
    // Closing one side of a split leaves the other one filling the screen.
    const split = state.split?.includes(href) ? state.split : null
    const partner = state.layout !== "desktop" ? split?.find((h) => h !== href) : undefined
    const stack = partner ? raise(partner) : state.stack
    set({ wins: state.wins.filter((x) => x.href !== href), stack: stack.filter((h) => h !== href), split: split ? null : state.split })
    announce(`Closed ${w.name}`)
    const opener = partner ? undefined : openers.get(href)
    openers.delete(href)
    const next = topVisible()
    if (next) {
      wm.focus(next.href, { moveFocus: false })
    } else if (state.layout !== "desktop" && !state.wins.some((x) => x.app === "home")) {
      router?.replace("/")
    } else {
      writeUrl("/")
      document.title = "RejectOS"
    }
    // A link in a window that has since been drawn again is found by its address.
    const address = opener?.getAttribute("href")
    const back = opener?.isConnected
      ? opener
      : address
        ? document.querySelector(`.win:not([data-win="${CSS.escape(href)}"]) a[href="${CSS.escape(address)}"]`)
        : null
    if (back) (back as HTMLElement).focus()
    else if (next) focusWindow(next.href)
  },

  /** Open a URL: focus its window when open, otherwise navigate to it. */
  go(href: string) {
    if (!find(href)?.node) return router?.push(href)
    // On a phone or tablet every app brought up is a step Back can undo.
    if (state.layout !== "desktop" && location.pathname !== href) {
      written = href
      history.pushState(null, "", href)
    }
    wm.focus(href)
  },

  /** Open several pages, the last one ending up in front. */
  openAll(hrefs: string[]) {
    queue = [...hrefs]
    drain()
  },

  /** The Home button and home bar of a phone or tablet. */
  home() {
    wm.go("/")
  },

  /** Tablet: ask for a second app to put beside this one. */
  pickSecond(href: string) {
    set({ picking: href, launcher: true })
  },

  cancelPick() {
    if (state.picking) set({ picking: null })
  },

  /** One side of a split takes the whole screen. */
  full(href: string) {
    set({ split: null })
    wm.focus(href, { moveFocus: false })
    focusWindow(href)
  },

  setRatio(ratio: number) {
    set({ ratio })
  },

  minimise(href: string) {
    const w = find(href)
    if (!w) return
    set({ wins: replaceWin(href, { min: true }) })
    announce(`Minimised ${w.name}`)
    const next = topVisible(href)
    if (next) wm.focus(next.href)
    else writeUrl("/")
  },

  setMode(href: string, mode: Mode) {
    const w = find(href)
    if (!w) return
    const next = w.mode === mode ? "normal" : mode
    set({ wins: replaceWin(href, { mode: next }) })
    // Brings it forward with its address and title, and loads one that has not been shown yet.
    wm.focus(href, { moveFocus: false })
    const words = { normal: "restored", max: "maximised", left: "snapped left", right: "snapped right" }
    announce(`${w.name} ${words[next]}`)
  },

  setRect(href: string, rect: Rect) {
    set({ wins: replaceWin(href, { rect, mode: "normal" }) })
  },

  setLayout(layout: Layout) {
    if (layout !== state.layout) set({ layout })
  },

  /** The browser changed size, so windows past its new edge come back into reach. */
  fit() {
    if (state.layout !== "desktop" || !state.wins.some((w) => w.rect)) return
    set({ wins: state.wins.map((w) => (w.rect ? { ...w, rect: clampRect(w.rect) } : w)) })
  },

  setReady() {
    set({ ready: true })
  },

  setLauncher(open: boolean) {
    set({ launcher: open })
  },

  setShortcuts(open: boolean) {
    set({ shortcuts: open })
  },

  setPower(power: Power) {
    set({ power })
  },

  closeAll() {
    state.wins.forEach((w) => wm.close(w.href))
  },

  /** Show the desktop: every window stays open, out of the way. */
  minimiseAll() {
    set({ wins: state.wins.map((w) => ({ ...w, min: true })) })
    writeUrl("/")
    announce("Showing the desktop")
  },

  /** Restart: close every window and go home. */
  reset() {
    set({ wins: [], stack: [], split: null, picking: null })
    openers.clear()
    written = null
    queue = []
    router?.replace("/")
  },

  announce,
}

// Saved layout: which windows were open, where, in which order. Restored
// windows come back minimised behind the one the URL asks for.
interface SavedWin extends WinMeta {
  rect: Rect | null
  mode: Mode
}

let erasing = false

/** Removes everything RejectOS saved in this browser and starts again. */
export function eraseEverything() {
  erasing = true
  try {
    for (const store of [localStorage, sessionStorage]) {
      Object.keys(store).filter((k) => k.startsWith(PREFIX)).forEach((k) => store.removeItem(k))
    }
  } catch {
    // Blocked storage holds nothing to remove.
  }
  // A full reload on purpose, so nothing held in memory writes the old state back.
  // One navigation, so the router starts no request that it then abandons.
  location.replace("/")
}

export function saveLayout() {
  if (erasing || !state.ready || state.layout !== "desktop") return
  const wins: SavedWin[] = state.stack
    .map((h) => find(h))
    .filter((w): w is Win => Boolean(w))
    .map(({ href, app, name, path, docTitle, icon, size, rect, mode }) => ({ href, app, name, path, docTitle, icon, size, rect, mode }))
  save(STORAGE.layout, { v: 1, wins })
}

export function restoreLayout() {
  if (state.layout !== "desktop") return
  const parsed = load(STORAGE.layout) as { v?: number; wins?: SavedWin[] } | null
  const saved = parsed?.v === 1 && Array.isArray(parsed.wins) ? parsed.wins : []
  // The browser may be smaller than it was last time.
  const known = saved.filter((s) => typeof s.href === "string" && s.href.startsWith("/")).map((s) => ({ ...s, rect: s.rect && clampRect(s.rect) }))
  const missing = known.filter((s) => !find(s.href))
  const restored: Win[] = missing.map((s) => ({ ...s, node: null, min: true, pid: ++pids, since: Date.now() }))
  // The window the address opened goes back to its old place too.
  const open = state.wins.map((w) => {
    const was = known.find((s) => s.href === w.href)
    return was ? { ...w, rect: was.rect, mode: was.mode } : w
  })
  set({ wins: [...restored, ...open], stack: [...missing.map((s) => s.href), ...state.stack] })
}

export function clearLayout() {
  save(STORAGE.layout, null)
  const keep = topVisible()
  set({ wins: keep ? [keep] : [], stack: keep ? [keep.href] : [] })
}
