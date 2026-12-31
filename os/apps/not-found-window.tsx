"use client"

import { usePathname, useSelectedLayoutSegments } from "next/navigation"
import type { ReactNode } from "react"
import { Window } from "../wm/window"

/** The 404 window takes the address that was asked for as its own. */
export function NotFoundWindow({ children }: { children: ReactNode }) {
  const here = usePathname()
  const asked = `/${useSelectedLayoutSegments().join("/")}`
  // The address bar follows the window in front, so it can already be another window's.
  // While it is still this one's, its spelling counts: the router encodes more characters.
  const href = decodeURIComponent(here) === decodeURIComponent(asked) ? here : asked
  return (
    <Window meta={{ href, app: "not-found", name: "Not found", path: href, docTitle: "No such file | Liam Henry", icon: "close" }}>
      {children}
    </Window>
  )
}
