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
  // The notice being held, by id: one closed under the pointer never says the pointer left.
  const [heldId, setHeld] = useState(0)
  const latest = notices[0]
  const held = latest?.id === heldId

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
        <div key={fresh.id} className="toast" onPointerEnter={() => setHeld(fresh.id)} onPointerLeave={() => setHeld(0)} onFocus={() => setHeld(fresh.id)} onBlur={() => setHeld(0)}>
          <NoticeRow notice={fresh} />
        </div>
      )}
    </div>
  )
}
