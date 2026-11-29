"use client"

import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { Window } from "../wm/window"

/** The 404 window takes the address that was asked for as its own. */
export function NotFoundWindow({ children }: { children: ReactNode }) {
  const href = usePathname()
  return (
    <Window meta={{ href, app: "not-found", name: "Not found", path: href, docTitle: "No such file | RejectModders", icon: "close" }}>
      {children}
    </Window>
  )
}
