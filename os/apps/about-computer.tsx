"use client"

// "About this computer": what is true about the machine the visitor is
// looking at, which is this browser tab. Used by the System app and Settings.
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { notify } from "../notify"
import { usePrefs } from "../prefs"
import { duration } from "../term/system"
import { useOs } from "../wm/store"
import { kilobytes, storedBytes } from "../processes"

const TAPS = 7

/**
 * The version number, which answers to being tapped seven times. The
 * administrator unlock takes this over by passing its own `onUnlock`.
 */
export function VersionTap({ version, onUnlock }: { version: string; onUnlock?: () => void }) {
  const taps = useRef(0)
  const [left, setLeft] = useState(TAPS)
  function tap() {
    taps.current = (taps.current % TAPS) + 1
    setLeft(TAPS - taps.current)
    if (taps.current < TAPS) return
    if (onUnlock) onUnlock()
    else notify("Developer mode", "There is no developer mode. That was excellent clicking, though.")
  }
  return (
    <>
      <button type="button" className="version-tap" onClick={tap} aria-describedby="version-hint">
        {version}
      </button>
      <span id="version-hint" className="sr-only">RejectOS version number</span>
      <span className="version-count" aria-live="polite">{left > 0 && left <= 3 ? `${left} more` : ""}</span>
    </>
  )
}

/**
 * The version number as the hidden way in: seven taps reveal Administrator,
 * which opens the owner's sign in. Hiding it is only for fun; the password
 * is what protects it.
 */
export function VersionUnlock({ version }: { version: string }) {
  const [unlocked, setUnlocked] = useState(false)
  return (
    <>
      <VersionTap
        version={version}
        onUnlock={() => {
          setUnlocked(true)
          notify("Administrator unlocked", "The owner's sign in is next to the version number.")
        }}
      />
      {unlocked && (
        <Link href="/admin" className="btn admin-link" prefetch={false}>
          Administrator
        </Link>
      )}
    </>
  )
}

function facts(windows: number, theme: string) {
  return [
    ["Computer", "This browser tab"],
    ["Display", `${window.innerWidth} by ${window.innerHeight} window`],
    ["Theme", theme],
    ["Windows open", String(windows)],
    ["Up for", duration(performance.now() / 1000)],
    ["Kept in this browser", kilobytes(storedBytes())],
  ]
}

export function ComputerFacts() {
  const windows = useOs((s) => s.wins.length)
  const ready = useOs((s) => s.ready)
  const { theme } = usePrefs()
  const [rows, setRows] = useState<string[][]>([])

  useEffect(() => {
    if (!ready) return
    const read = () => setRows(facts(windows, theme))
    const first = requestAnimationFrame(read)
    const every = setInterval(read, 2000)
    window.addEventListener("resize", read)
    return () => {
      cancelAnimationFrame(first)
      clearInterval(every)
      window.removeEventListener("resize", read)
    }
  }, [ready, windows, theme])

  return (
    <>
      <dl className="facts">
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">These are worked out here to show you. Nothing about your computer is sent anywhere.</p>
    </>
  )
}
