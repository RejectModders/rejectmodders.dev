// Visitor preferences, stored one per key in localStorage and mirrored onto
// <html> as data attributes, which is what the CSS reads. The head script
// applies the same ones before first paint.
import { useSyncExternalStore } from "react"
import { ATTRIBUTES, OPTIONS, type Prefs } from "./options"
import { PREFIX } from "./storage"

export type { Prefs }
export type ThemePref = Prefs["theme"]

const names = Object.keys(OPTIONS) as (keyof Prefs)[]
export const prefKey = (name: keyof Prefs) => `${PREFIX}${name.toLowerCase()}`

export const defaults = Object.fromEntries(names.map((n) => [n, OPTIONS[n][0]])) as Prefs

function read(): Prefs {
  try {
    return Object.fromEntries(
      names.map((n) => {
        const saved = localStorage.getItem(prefKey(n))
        return [n, saved !== null && (OPTIONS[n] as readonly string[]).includes(saved) ? saved : defaults[n]]
      }),
    ) as Prefs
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
  for (const name of ATTRIBUTES) d.dataset[name] = p[name]
}

export function getPrefs(): Prefs {
  current ??= read()
  return current
}

function publish(next: Prefs) {
  current = next
  apply(next)
  listeners.forEach((l) => l())
}

export function setPrefs(patch: Partial<Prefs>) {
  try {
    for (const [name, value] of Object.entries(patch)) localStorage.setItem(prefKey(name as keyof Prefs), value)
  } catch {
    // Without storage the choice lasts until the tab closes.
  }
  publish({ ...getPrefs(), ...patch })
}

export function resetPrefs() {
  try {
    for (const name of names) localStorage.removeItem(prefKey(name))
  } catch {
    // Nothing stored.
  }
  publish(defaults)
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
