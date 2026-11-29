"use client"

import { useLayoutEffect, type ReactNode } from "react"
import { useOs, wm, type WinMeta } from "./store"
import { WindowFrame } from "./window-frame"

/**
 * Rendered by every page where the router puts it. On the server and during
 * hydration it draws the window in place, so the HTML holds the content.
 * Once the Shell is live it hands the content to the window store and
 * renders nothing; the Shell draws the window from then on.
 */
export function Window({ meta, children }: { meta: WinMeta; children: ReactNode }) {
  const ready = useOs((s) => s.ready)

  useLayoutEffect(() => {
    wm.mount(meta, children)
  }, [meta, children])

  if (ready) return null
  return (
    <WindowFrame win={{ ...meta, node: null, rect: null, mode: "normal", min: false, pid: 0, since: 0 }} focused z={1}>
      {children}
    </WindowFrame>
  )
}
