"use client"

import { useEffect } from "react"
import { usePrefs } from "../prefs"
import { getState, wm } from "../wm/store"

const SIGNS = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart", "scroll"]

/** Puts RejectOS to sleep after the chosen quiet spell. */
export function useScreensaver() {
  const { saver } = usePrefs()
  useEffect(() => {
    if (saver === "off") return
    let timer = 0
    const sleep = () => {
      // Using the music player's frame sends no events here, so it counts as awake.
      if (getState().power === "on" && !(document.activeElement instanceof HTMLIFrameElement)) wm.setPower("asleep")
      else stir()
    }
    const stir = () => {
      clearTimeout(timer)
      timer = window.setTimeout(sleep, Number(saver) * 60_000)
    }
    stir()
    SIGNS.forEach((s) => window.addEventListener(s, stir, { capture: true, passive: true }))
    return () => {
      clearTimeout(timer)
      SIGNS.forEach((s) => window.removeEventListener(s, stir, { capture: true }))
    }
  }, [saver])
}
