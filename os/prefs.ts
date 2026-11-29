// Visitor preferences: theme, motion, wallpaper and booting. Stored in
// localStorage and mirrored onto <html> as data attributes, which is what
// the CSS reads. The same logic runs as an inline script before first paint.
import { useSyncExternalStore } from "react"
import { STORAGE } from "./storage"

export type ThemePref = "system" | "light" | "dark"
export type MotionPref = "system" | "reduce"
export type WallpaperPref = "signal" | "plain"
export type BootPref = "always" | "session" | "off"

export interface Prefs {
  theme: ThemePref
  motion: MotionPref
  wallpaper: WallpaperPref
  boot: BootPref
  bootLog: boolean
}

const defaults: Prefs = { theme: "system", motion: "system", wallpaper: "signal", boot: "session", bootLog: true }

function read(): Prefs {
  try {
    const t = localStorage.getItem(STORAGE.theme)
    const m = localStorage.getItem(STORAGE.motion)
    const w = localStorage.getItem(STORAGE.wallpaper)
    const b = localStorage.getItem(STORAGE.boot)
    return {
      theme: t === "light" || t === "dark" ? t : "system",
      motion: m === "reduce" ? "reduce" : "system",
      wallpaper: w === "plain" ? "plain" : "signal",
      boot: b === "always" || b === "off" ? b : "session",
      bootLog: localStorage.getItem(STORAGE.bootLog) !== "off",
    }
  } catch {
    return defaults
  }
}

let current: Prefs | null = null
const listeners = new Set<() => void>()

export function apply(p: Prefs) {
  const d = document.documentElement
  const dark = p.theme === "dark" || (p.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches)
  d.dataset.theme = dark ? "dark" : "light"
  d.dataset.themePref = p.theme
  d.dataset.motion = p.motion
  d.dataset.wallpaper = p.wallpaper
}

export function getPrefs(): Prefs {
  current ??= read()
  return current
}

export function setPrefs(patch: Partial<Prefs>) {
  const next = { ...getPrefs(), ...patch }
  current = next
  try {
    localStorage.setItem(STORAGE.theme, next.theme)
    localStorage.setItem(STORAGE.motion, next.motion)
    localStorage.setItem(STORAGE.wallpaper, next.wallpaper)
    localStorage.setItem(STORAGE.boot, next.boot)
    localStorage.setItem(STORAGE.bootLog, next.bootLog ? "on" : "off")
  } catch {
    // Without storage the choice lasts until the tab closes.
  }
  apply(next)
  listeners.forEach((l) => l())
}

export function resetPrefs() {
  try {
    for (const key of [STORAGE.theme, STORAGE.motion, STORAGE.wallpaper, STORAGE.boot, STORAGE.bootLog]) localStorage.removeItem(key)
  } catch {
    // Nothing stored.
  }
  current = { ...defaults }
  apply(current)
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  const media = matchMedia("(prefers-color-scheme: dark)")
  const onSystem = () => getPrefs().theme === "system" && apply(getPrefs())
  media.addEventListener("change", onSystem)
  return () => {
    listeners.delete(l)
    media.removeEventListener("change", onSystem)
  }
}

export const usePrefs = () => useSyncExternalStore(subscribe, getPrefs, () => defaults)

export const prefersReducedMotion = () =>
  getPrefs().motion === "reduce" || matchMedia("(prefers-reduced-motion: reduce)").matches
