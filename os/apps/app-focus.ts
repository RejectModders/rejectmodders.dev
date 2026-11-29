"use client"

import { useEffect, type RefObject } from "react"
import { getState } from "../wm/store"

/**
 * An app that has just appeared in front takes the keyboard, unless the
 * visitor is already somewhere else. The app marks its target with data-play.
 */
export function useAppFocus(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const app = ref.current
    const front = app?.closest("[data-win]")?.getAttribute("data-win") === getState().stack.at(-1)
    const waiting = document.activeElement === document.body || document.activeElement === app?.closest(".app-stage")
    if (front && waiting) app?.querySelector<HTMLElement>("[data-play]")?.focus({ preventScroll: true })
  }, [ref])
}
