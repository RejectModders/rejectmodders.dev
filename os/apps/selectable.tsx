"use client"

import { useRef, type ReactNode } from "react"
import { useSelection } from "../shell/selection"

/** A file list whose rows select like they do on a desktop. */
export function Selectable({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useSelection(ref, { items: "[data-item]", ignore: "thead, button" })
  return (
    <div ref={ref} className="selectable" tabIndex={-1}>
      {children}
    </div>
  )
}
