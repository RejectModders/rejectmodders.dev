"use client"

import { useEffect } from "react"
import { notify } from "../notify"
import { PREFIX } from "../storage"

const KEY = `${PREFIX}announced`

/** The owner's announcement as a notification, once per browser session (again when its text changes). */
export function Announcement({ text, href }: { text: string; href: string }) {
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        if (sessionStorage.getItem(KEY) === text + href) return
        sessionStorage.setItem(KEY, text + href)
      } catch {}
      notify("Announcement", text, href || undefined)
    }, 2600)
    return () => clearTimeout(id)
  }, [text, href])
  return null
}
