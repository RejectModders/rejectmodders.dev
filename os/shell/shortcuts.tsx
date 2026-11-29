"use client"

import { useEffect, useRef } from "react"
import { useOs, wm } from "../wm/store"

export const SHORTCUTS: [string, string][] = [
  ["Ctrl+K", "Search apps, projects and open windows"],
  ["Alt+Shift+Left", "Snap the window to the left half"],
  ["Alt+Shift+Right", "Snap the window to the right half"],
  ["Alt+Shift+Up", "Maximise or restore the window"],
  ["Alt+Shift+Down", "Restore, then minimise the window"],
  ["Alt+Shift+M", "Open the window menu: move, resize, snap, close"],
  ["Alt+Shift+S", "Show these shortcuts"],
  ["Shift+F10", "Context menu on the desktop or a title bar"],
  ["Enter", "Open the selected icons or files"],
  ["Ctrl+Arrows", "Move the selected desktop icons"],
  ["Escape", "Clear the selection, close a menu or leave the lock screen"],
  ["F2 / Delete", "Rename a note, or move it to the Trash"],
]

export function Shortcuts() {
  const open = useOs((s) => s.shortcuts)
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (open && d && !d.open) d.showModal()
    else if (!open && d?.open) d.close()
  }, [open])

  return (
    <dialog ref={ref} className="sheet" aria-labelledby="shortcuts-title" onClose={() => wm.setShortcuts(false)}>
      <h2 id="shortcuts-title">Keyboard shortcuts</h2>
      <dl className="keys">
        {SHORTCUTS.map(([k, v]) => (
          <div key={k}>
            <dt><kbd>{k}</kbd></dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p className="muted">Every window action is also in its window menu, the button at the left of its title bar.</p>
      <form method="dialog">
        <button className="btn" autoFocus>Close</button>
      </form>
    </dialog>
  )
}
