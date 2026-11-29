"use client"

import { useEffect, useRef, useState } from "react"
import { getPrefs, prefersReducedMotion } from "../prefs"
import { useOs, wm } from "../wm/store"
import { bootLog } from "./boot-log"

/** The full boot log. Plays only from Power, Restart or the reboot command. */
export function BootSequence({ version }: { version: string }) {
  const rebooting = useOs((s) => s.power === "restart")
  if (!rebooting) return null
  return <BootLog version={version} />
}

function finish() {
  wm.reset()
  wm.setPower("on")
}

function BootLog({ version }: { version: string }) {
  const all = bootLog(version)
  const [still] = useState(() => prefersReducedMotion())
  const [skip] = useState(() => getPrefs().bootLog === "off")
  const [shown, setShown] = useState(still ? all.length : 0)
  const button = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    if (skip) {
      finish()
      return
    }
    if (!dialog.current?.open) dialog.current?.showModal()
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
    <dialog ref={dialog} className="bootlog" aria-label="Restarting RejectOS" onCancel={(e) => e.preventDefault()}>
      <pre className="bootlog-text" aria-live="off">
        {all.slice(0, shown).join("\n")}
        {!still && <span className="bootlog-cursor" aria-hidden="true" />}
      </pre>
      <button ref={button} type="button" className="btn" onClick={finish}>
        {still ? "Continue" : "Skip"}
      </button>
    </dialog>
  )
}
