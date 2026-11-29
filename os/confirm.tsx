"use client"

// "Are you sure?" on the native dialog, for anything that cannot be undone.
import { useEffect, useId, useRef } from "react"

export function Confirm({ title, body, action, onConfirm, onClose }: { title: string; body: string; action: string; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-labelledby={id} onClose={onClose}>
      <h2 id={id}>{title}</h2>
      <p>{body}</p>
      <form method="dialog" className="row sheet-actions">
        <button className="btn" autoFocus>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={() => { onConfirm(); ref.current?.close() }}>{action}</button>
      </form>
    </dialog>
  )
}
