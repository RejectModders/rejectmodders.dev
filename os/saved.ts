// One record kept in this browser that several parts of the OS read and write:
// notes, pictures, the trash. Changing it tells every subscriber.
import { useSyncExternalStore } from "react"
import { load, save } from "./storage"

export function saved<T>(key: string, check: (raw: unknown) => T) {
  let value: { is: T } | null = null
  let kept = true
  const initial = check(null)
  const listeners = new Set<() => void>()
  const get = () => (value ??= { is: check(load(key)) }).is
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }
  // Another tab changed the record, or cleared them all. Without this, the next save here would undo it.
  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
      if (e.key !== key && e.key !== null) return
      // Work that did not fit is only here, so it stays unless the record was cleared.
      if (!kept && e.newValue !== null) return
      kept = true
      value = null
      listeners.forEach((l) => l())
    })
  }
  return {
    key,
    get,
    subscribe,
    /** False when the browser would not keep it; it still holds for this visit. */
    set(next: T) {
      value = { is: next }
      kept = save(key, next)
      listeners.forEach((l) => l())
      return kept
    },
    use: () => useSyncExternalStore(subscribe, get, () => initial),
  }
}

/** Saved lists drop anything that is not what they hold. */
export const list = <T,>(raw: unknown, valid: (item: Partial<T>) => boolean): T[] =>
  Array.isArray(raw) ? (raw.filter((x) => x && typeof x === "object" && valid(x)) as T[]) : []
