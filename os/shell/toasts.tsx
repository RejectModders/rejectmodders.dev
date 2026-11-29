"use client"

import { useEffect, useState } from "react"
import { useNotices } from "../notify"
import { usePrefs } from "../prefs"
import { NoticeRow } from "./tray"

const TOAST_MS = 7000

/** The newest notice, shown briefly over the desktop unless Do not disturb is on. */
export function Toasts() {
  const notices = useNotices()
  const { toasts } = usePrefs()
  const [gone, setGone] = useState(0)
  const [held, setHeld] = useState(false)
  const latest = notices[0]

  useEffect(() => {
    if (!latest || held) return
    const id = setTimeout(() => setGone(latest.id), TOAST_MS)
    return () => clearTimeout(id)
  }, [latest, held])

  const fresh = toasts === "on" && latest && !latest.read && latest.id > gone ? latest : null
  return (
    <div className="toasts" role="log" aria-label="New notification">
      {fresh && (
        // Resting the pointer or the keyboard on it keeps it there.
        <div key={fresh.id} className="toast" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
          <NoticeRow notice={fresh} />
        </div>
      )}
    </div>
  )
}
