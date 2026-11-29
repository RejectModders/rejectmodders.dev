"use client"

import { Activity, useLayoutEffect, type ReactNode } from "react"
import { useOs, wm, type WinMeta } from "./store"
import { WindowFrame } from "./window-frame"

/**
 * Rendered by every page where the router puts it. On the server and during
 * hydration it draws the window in place, so the HTML holds the content.
 *
 * Once the Shell is live it normally hands the content to the window store and
 * renders nothing; the Shell draws the window from then on. The exception is a
 * page marked `still` that loaded with the site: rebuilding it would only cost
 * time, so it stays where the server put it until the router leaves the page.
 * `still` is for pages with no state of their own, which can be drawn again
 * later without losing anything.
 */
export function Window({ meta, still = false, children }: { meta: WinMeta; still?: boolean; children: ReactNode }) {
  const ready = useOs((s) => s.ready)
  const held = useOs((s) => s.held === meta.href)
  const win = useOs((s) => s.wins.find((w) => w.href === meta.href))
  const top = useOs((s) => s.stack.at(-1) === meta.href)
  const z = useOs((s) => s.stack.indexOf(meta.href) + 1)

  useLayoutEffect(() => {
    wm.mount(meta, children, still)
  }, [meta, still, children])

  useLayoutEffect(() => () => wm.release(meta.href), [meta.href])

  if (ready && !(held && win)) return null
  const shown = ready && win ? win : { ...meta, node: null, rect: null, mode: "normal" as const, min: false, pid: 0, since: 0 }
  return (
    <Activity mode={shown.min ? "hidden" : "visible"}>
      <WindowFrame win={shown} focused={!ready || (top && !shown.min)} z={ready ? z : 1}>
        {children}
      </WindowFrame>
    </Activity>
  )
}
