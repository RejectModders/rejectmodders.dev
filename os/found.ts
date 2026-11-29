// The hidden things a visitor has come across, so each is celebrated once and
// the secret wallpaper stays unlocked.
import { notify } from "./notify"
import { saved } from "./saved"
import { STORAGE } from "./storage"

export const found = saved(STORAGE.found, (raw) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : []))

/** Records a discovery and says so the first time. True when it was new. */
export function discover(id: string, title: string, body: string) {
  if (found.get().includes(id)) return false
  found.set([...found.get(), id])
  notify(title, body)
  return true
}
