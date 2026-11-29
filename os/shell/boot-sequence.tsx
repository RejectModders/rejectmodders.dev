"use client"

import { useEffect, useRef, useState } from "react"
import { getPrefs, prefersReducedMotion } from "../prefs"
import { useOs, wm } from "../wm/store"

const lines = (v: string) => [
  `RejectOS BIOS ${v}  (C) RejectModders Systems`,
  "CPU: RM386SX-40  Cache: 64KB",
  "Memory test: 65536K OK",
  "Primary master: RM-QUANTUM LPS40S 40MB",
  "Booting from hard disk...",
  `[    0.000000] RejectOS ${v}-rm (liam@rejectmodders.dev)`,
  "[    0.041233] Command line: root=/dev/hda1 ro quiet",
  "[    0.183921] CPU0: RM386SX-40 detected, 65536K memory",
  "[    0.402011] pci 0000:00:00.0: bridge configuration",
  "[    0.812233] fs: mounted /home/liam read only",
  "[    1.203441] Freeing unused kernel memory: 640K",
  "[    1.611200] random: crng init done",
  "[    1.844931] rmwm: window manager starting",
  `[    2.010004] Welcome to RejectOS ${v}`,
]

/** The full boot log. Plays only from Power, Restart or the reboot command. */
export function BootSequence({ version }: { version: string }) {
  const rebooting = useOs((s) => s.rebooting)
  if (!rebooting) return null
  return <BootLog version={version} />
}

function finish() {
  wm.reset()
  wm.setRebooting(false)
}

function BootLog({ version }: { version: string }) {
  const all = lines(version)
  const [still] = useState(() => prefersReducedMotion())
  const [skip] = useState(() => !getPrefs().bootLog)
  const [shown, setShown] = useState(still ? all.length : 0)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (skip) {
      finish()
      return
    }
    button.current?.focus()
    if (still) return
    const id = setInterval(() => setShown((n) => n + 1), 270)
    return () => clearInterval(id)
  }, [skip, still])

  useEffect(() => {
    if (!still && shown > all.length + 1) finish()
  }, [shown, still, all.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && finish()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  if (skip) return null
  return (
    <div className="bootlog" role="dialog" aria-modal="true" aria-label="Restarting RejectOS">
      <pre className="bootlog-text" aria-live="off">
        {all.slice(0, shown).join("\n")}
        {!still && <span className="bootlog-cursor" aria-hidden="true" />}
      </pre>
      <button ref={button} type="button" className="btn" onClick={finish}>
        {still ? "Continue" : "Skip"}
      </button>
    </div>
  )
}
