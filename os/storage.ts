// Browser storage keys. The version segment lets a later release drop old
// state instead of misreading it.
export const PREFIX = "rejectos:v1:"

export const STORAGE = {
  theme: `${PREFIX}theme`,
  /** Boot screen choice. */
  boot: `${PREFIX}boot`,
  /** Session storage: the boot screen has played in this tab. */
  booted: `${PREFIX}booted`,
  layout: `${PREFIX}layout`,
  icons: `${PREFIX}icons`,
  terminal: `${PREFIX}terminal`,
  notes: `${PREFIX}notes`,
  pictures: `${PREFIX}pictures`,
  wallpaperImage: `${PREFIX}wallpaper-image`,
  trash: `${PREFIX}trash`,
  scores: `${PREFIX}scores`,
  /** Set once the welcome notice has been shown. */
  welcomed: `${PREFIX}welcomed`,
  /** Hidden things the visitor has found. */
  found: `${PREFIX}found`,
} as const

/** Reads a saved record. Missing, blocked or broken storage gives the fallback. */
export function load(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null")
  } catch {
    return null
  }
}

/**
 * Saves a record, or removes it when given null. False when storage is full or
 * blocked; the change then lasts until the tab closes.
 */
export function save(key: string, value: unknown): boolean {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}
