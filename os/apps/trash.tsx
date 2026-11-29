"use client"

import { useRef, useState } from "react"
import { Confirm } from "../confirm"
import { Icon } from "../icons"
import { useContextMenu } from "../menu"
import { purge, restore, trash } from "../trash"
import { wm } from "../wm/store"
import { useAppFocus } from "./app-focus"

export default function Trash() {
  const items = trash.use()
  const [chosen, setChosen] = useState<string | null>(null)
  const [ask, setAsk] = useState<"one" | "all" | null>(null)
  const [problem, setProblem] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const [menu, openMenu] = useContextMenu("Trash item")
  useAppFocus(root)
  const item = items.find((t) => t.id === chosen) ?? items[0] ?? null

  function putBack(id: string) {
    const name = items.find((t) => t.id === id)?.name
    const wrong = restore(id)
    setProblem(wrong ?? "")
    if (!wrong) wm.announce(`${name} restored`)
  }

  return (
    <div ref={root} className="panes">
      <div className="pane-list">
        <div className="pane-bar">
          <button type="button" className="btn" data-play={!item || undefined} disabled={!items.length} onClick={() => setAsk("all")}>Empty Trash</button>
        </div>
        <ul aria-label="Items in the Trash">
          {items.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                data-play={t.id === item?.id || undefined}
                aria-current={t.id === item?.id ? "true" : undefined}
                onClick={() => setChosen(t.id)}
                onDoubleClick={() => putBack(t.id)}
                onContextMenu={(e) => {
                  setChosen(t.id)
                  openMenu(e, [
                    { label: "Restore", onSelect: () => putBack(t.id) },
                    { label: "Delete forever", onSelect: () => setAsk("one"), separatorBefore: true },
                  ])
                }}
              >
                <Icon name={t.kind === "note" ? "document" : "image"} size={14} />
                {t.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {item ? (
        <div className="pane-main">
          <div className="pane-bar">
            <button type="button" className="btn" onClick={() => putBack(item.id)}>Restore</button>
            <button type="button" className="btn" onClick={() => setAsk("one")}>Delete forever</button>
          </div>
          {item.kind === "note" ? (
            <pre className="trash-text" tabIndex={0} aria-label={`Contents of ${item.name}`}>{item.data}</pre>
          ) : (
            <div className="viewer-stage">
              {/* eslint-disable-next-line @next/next/no-img-element -- the visitor's own drawing, held as data */}
              <img src={item.data} alt={`Drawing ${item.name}`} />
            </div>
          )}
          <p className="pane-note" role="status">{problem || (item.at ? `Deleted ${new Date(item.at).toLocaleString()}` : "Deleted before you got here.")}</p>
        </div>
      ) : (
        <p className="empty" role="status">The Trash is empty.</p>
      )}
      {menu}
      {ask && (
        <Confirm
          title={ask === "all" ? "Empty the Trash?" : `Delete ${item?.name} forever?`}
          body="This cannot be undone."
          action={ask === "all" ? "Empty Trash" : "Delete forever"}
          onConfirm={() => (ask === "all" ? trash.set([]) : item && purge(item.id))}
          onClose={() => setAsk(null)}
        />
      )}
    </div>
  )
}
