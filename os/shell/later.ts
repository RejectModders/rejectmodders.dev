// For parts of the shell that can wait until after the first screen.
import { useEffect, useState } from "react"

/** False until the value first becomes true, then true for good. */
export function useEver(now: boolean) {
  const [ever, setEver] = useState(now)
  if (now && !ever) setEver(true)
  return ever || now
}

/**
 * A module fetched at the visitor's first touch, key or pointer movement, and
 * handed over once it is wanted. React's own lazy loading holds a new part back
 * for a moment, which would swallow what someone types straight after opening it.
 * `load` must be the same function on every render.
 */
export function usePart<T>(load: () => Promise<T>, wanted: boolean) {
  const [part, setPart] = useState<T | null>(null)
  useEffect(() => {
    const signs = ["pointermove", "pointerdown", "keydown"]
    const stop = () => signs.forEach((sign) => window.removeEventListener(sign, warm, true))
    const warm = () => {
      stop()
      // A failure here is tried again when the part is asked for.
      load().catch(() => {})
    }
    signs.forEach((sign) => window.addEventListener(sign, warm, true))
    return stop
  }, [load])
  useEffect(() => {
    if (wanted) load().then((found) => setPart(() => found))
  }, [load, wanted])
  return part
}

/** True once the browser has had a quiet moment after the page went live. */
export function useIdle() {
  const [idle, setIdle] = useState(false)
  useEffect(() => {
    const done = () => setIdle(true)
    // Safari has no requestIdleCallback.
    if (!window.requestIdleCallback) {
      const id = setTimeout(done, 200)
      return () => clearTimeout(id)
    }
    const id = requestIdleCallback(done, { timeout: 1500 })
    return () => cancelIdleCallback(id)
  }, [])
  return idle
}
