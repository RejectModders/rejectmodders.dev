// The hidden things. All of them are harmless, say what they are, and end on
// their own or with any key.
import { found, discover } from "./found"
import { notify } from "./notify"
import { setPrefs } from "./prefs"
import { play } from "./sound"
import { wm } from "./wm/store"

export type Egg = "arcade" | "pink" | "panic"

const PINK_MS = 9000
let pinkTimer: number | undefined

export const eggs: Record<Egg, () => void> = {
  arcade() {
    const fresh = discover("arcade", "Secret wallpaper unlocked", "Arcade now lives in Settings, under Appearance.")
    setPrefs({ wallpaper: "arcade" })
    if (!fresh) notify("Arcade", "The arcade wallpaper is back.")
    play("win")
  },
  // A small wave to is-it.pink.
  pink() {
    clearTimeout(pinkTimer)
    document.documentElement.dataset.pink = "yes"
    pinkTimer = window.setTimeout(() => delete document.documentElement.dataset.pink, PINK_MS)
    if (!found.get().includes("pink")) discover("pink", "Is it pink?", "Yes. Very. It wears off in a moment. The page that asks properly lives at is-it.pink.")
    else notify("Is it pink?", "Still yes.")
  },
  panic() {
    wm.setPower("panic")
    play("bad")
  },
}

const CODE = ["arrowup", "arrowup", "arrowdown", "arrowdown", "arrowleft", "arrowright", "arrowleft", "arrowright", "b", "a"]
const COLOUR = ["p", "i", "n", "k"]

/** Places where typing means something else. */
const BUSY = "input, textarea, select, [contenteditable], .app-stage, .tty, dialog"

/** Watches the desktop for the old cheat code and for one colour. */
export function watchSecretKeys() {
  let typed: string[] = []
  const ends = (word: string[]) => word.length <= typed.length && word.every((k, i) => typed[typed.length - word.length + i] === k)
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as Element).closest?.(BUSY)) return
    typed = [...typed, e.key.toLowerCase()].slice(-CODE.length)
    if (ends(CODE)) eggs.arcade()
    else if (ends(COLOUR)) eggs.pink()
    else return
    typed = []
  }
  window.addEventListener("keydown", onKey)
  return () => window.removeEventListener("keydown", onKey)
}
