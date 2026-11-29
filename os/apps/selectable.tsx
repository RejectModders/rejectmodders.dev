"use client"

import { useRef, type ReactNode } from "react"
import { useContextMenu } from "../menu"
import { linkItems } from "../shell/link-items"
import { useSelection } from "../shell/selection"

/** A file list whose rows select like they do on a desktop. */
export function Selectable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [menu, openMenu] = useContextMenu("File")
  useSelection(ref, { items: "[data-item]", ignore: "thead, button, .menu" })
  return (
    <div
      ref={ref}
      className="selectable"
      tabIndex={-1}
      onContextMenu={(e) => {
        const link = (e.target as Element).closest("[data-item]")?.querySelector("a")
        if (link) openMenu(e, linkItems(link))
      }}
    >
      {children}
      {menu}
    </div>
  )
}
