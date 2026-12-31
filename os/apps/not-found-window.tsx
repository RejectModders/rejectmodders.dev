"use client"

import { useSelectedLayoutSegments } from "next/navigation"
import type { ReactNode } from "react"
import { Window } from "../wm/window"

/** The 404 window takes the address that was asked for as its own. */
export function NotFoundWindow({ children }: { children: ReactNode }) {
  // The address bar follows the window in front, so it can already be another window's.
  const href = `/${useSelectedLayoutSegments().join("/")}`
  return (
    <Window meta={{ href, app: "not-found", name: "Not found", path: href, docTitle: "No such file | Liam Henry", icon: "close" }}>
      {children}
    </Window>
  )
}
