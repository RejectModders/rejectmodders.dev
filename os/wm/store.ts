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
// router accepts without fetching.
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
const openedInApp = new Set<string>()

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

/** Moves keyboard focus into a window, waiting a few frames for it to draw. */
function focusWindow(href: string, tries = 20) {
  requestAnimationFrame(() => {
    const frame = document.querySelector(`[data-win="${CSS.escape(href)}"]`)
    // An app may name its own focus target, such as the terminal prompt.
    const target =
      frame?.querySelector<HTMLElement>("[data-autofocus]") ??
      frame?.querySelector<HTMLElement>("h1:not(.sr-only)") ??
      frame?.querySelector<HTMLElement>(".win-body")
    if (!target) {
      if (tries > 0) focusWindow(href, tries - 1)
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

/** On a phone only Home, the app in front and the music player stay open. */
function prunePhone(keep: string) {
  if (state.layout !== "phone") return
  const wins = state.wins.filter((w) => w.href === keep || w.app === "home" || w.app === "music")
  if (wins.length !== state.wins.length) {
    set({ wins, stack: state.stack.filter((h) => wins.some((w) => w.href === h)) })
  }
}

function open(meta: WinMeta, node: ReactNode) {
  const win: Win = { ...meta, node, rect: state.ready ? cascade(meta.size) : null, mode: "normal", min: false, pid: ++pids, since: Date.now() }
  set({ wins: [...state.wins, win], stack: raise(meta.href) })
  document.title = meta.docTitle
  prunePhone(meta.href)
  if (state.ready) {
    openedInApp.add(meta.href)
    const active = document.activeElement === document.body ? departed : document.activeElement
    if (active) openers.set(meta.href, active)
    departed = null
    announce(`Opened ${meta.name}`)
    focusWindow(meta.href)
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
    const changed = w.min || state.stack[state.stack.length - 1] !== href
    set({ wins: w.min ? replaceWin(href, { min: false }) : state.wins, stack: raise(href) })
    if (!opts.fromUrl) writeUrl(href)
    document.title = w.docTitle
    prunePhone(href)
    if (changed && opts.moveFocus !== false) focusWindow(href)
  },

  close(href: string) {
    const w = find(href)
    if (!w) return
    set({ wins: state.wins.filter((x) => x.href !== href), stack: state.stack.filter((h) => h !== href) })
    openedInApp.delete(href)
    announce(`Closed ${w.name}`)
    const opener = openers.get(href)
    openers.delete(href)
    const next = topVisible()
    if (next) {
      wm.focus(next.href, { moveFocus: false })
    } else if (state.layout === "phone" && !state.wins.some((x) => x.app === "home")) {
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
    if (find(href)?.node) wm.focus(href)
    else router?.push(href)
  },

  /** Open several pages, the last one ending up in front. */
  openAll(hrefs: string[]) {
    queue = [...hrefs]
    drain()
  },

  /** Phone app bar Back: step back in history when this app was opened here. */
  back(href: string) {
    if (openedInApp.has(href) && history.length > 1) history.back()
    else wm.close(href)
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
    set({ wins: replaceWin(href, { mode: next, min: false }), stack: raise(href) })
    const words = { normal: "restored", max: "maximised", left: "snapped left", right: "snapped right" }
    announce(`${w.name} ${words[next]}`)
  },

  setRect(href: string, rect: Rect) {
    set({ wins: replaceWin(href, { rect, mode: "normal" }) })
  },

  setLayout(layout: Layout) {
    if (layout !== state.layout) set({ layout })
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
    set({ wins: [], stack: [] })
    openers.clear()
    openedInApp.clear()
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
  const missing = saved.filter((s) => typeof s.href === "string" && s.href.startsWith("/") && !find(s.href))
  if (!missing.length) return
  const restored: Win[] = missing.map((s) => ({ ...s, node: null, min: true, pid: ++pids, since: Date.now() }))
  set({ wins: [...restored, ...state.wins], stack: [...missing.map((s) => s.href), ...state.stack] })
}

export function clearLayout() {
  save(STORAGE.layout, null)
  const keep = topVisible()
  set({ wins: keep ? [keep] : [], stack: keep ? [keep.href] : [] })
}
