"use client"

import { plural } from "@/lib/plural"
import Link from "next/link"
import { useRef, useState } from "react"
import { Icon } from "../icons"
import { useContextMenu } from "../menu"
import { freeName, nameProblem, NOTE_LIMIT, notes } from "../notes"
import { deleteNote } from "../trash"
import { wm } from "../wm/store"
import { useAppFocus } from "./app-focus"

export default function Notes() {
  const all = notes.use()
  const names = Object.keys(all).sort((a, b) => a.localeCompare(b))
  const [chosen, setChosen] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [problem, setProblem] = useState("")
  const root = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLTextAreaElement>(null)
  const [menu, openMenu] = useContextMenu("Note")
  useAppFocus(root)

  // The chosen note, or the first one when it has gone.
  const open = chosen !== null && Object.hasOwn(all, chosen) ? chosen : (names[0] ?? null)

  function keep(next: Record<string, string>) {
    setProblem(notes.set(next) ? "" : "The browser has no room to save this.")
  }

  /** What had focus has gone, so it moves to the open note in the list, or to New note. */
  function refocus() {
    requestAnimationFrame(() => (root.current?.querySelector<HTMLElement>('[aria-current="true"]') ?? root.current?.querySelector("button"))?.focus())
  }

  function add() {
    const name = freeName(all, "untitled.txt")
    keep({ ...all, [name]: "" })
    setChosen(name)
    setRenaming(null)
    requestAnimationFrame(() => text.current?.focus())
  }

  function remove(name: string) {
    const wrong = deleteNote(name)
    setProblem(wrong ?? "")
    if (wrong) return
    setRenaming(null)
    wm.announce(`${name} moved to the Trash`)
    refocus()
  }

  function stopRenaming() {
    setRenaming(null)
    refocus()
  }

  function rename(from: string, wanted: string) {
    const to = wanted.trim()
    if (to === from) return stopRenaming()
    const wrong = nameProblem(to) ?? (Object.hasOwn(all, to) ? "A note already has that name." : null)
    if (wrong) return setProblem(wrong)
    keep(Object.fromEntries(Object.entries(all).map(([n, body]) => [n === from ? to : n, body])))
    setChosen(to)
    stopRenaming()
  }

  const menuFor = (name: string) => [
    { label: "Open", onSelect: () => setChosen(name) },
    { label: "Rename", onSelect: () => { setChosen(name); setRenaming(name) } },
    { label: "Move to Trash", onSelect: () => remove(name), separatorBefore: true },
  ]

  return (
    <div ref={root} className="panes">
      <div className="pane-list">
        <div className="pane-bar">
          <button type="button" className="btn" data-play={open === null || undefined} onClick={add}>New note</button>
          <Link href="/trash" className="btn" prefetch={false}>Trash</Link>
        </div>
        <ul aria-label="Notes">
          {names.map((name) => (
            <li key={name}>
              <button
                type="button"
                aria-current={name === open ? "true" : undefined}
                onClick={() => { setChosen(name); setRenaming(null) }}
                onContextMenu={(e) => openMenu(e, menuFor(name))}
                onKeyDown={(e) => {
                  if (e.key === "Delete" && !e.repeat) remove(name)
                  if (e.key === "F2") { setChosen(name); setRenaming(name) }
                }}
              >
                <Icon name="document" size={14} />
                {name}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {open === null ? (
        <p className="empty">No notes. Make one with New note, or in the terminal with nano ~/notes/todo.txt.</p>
      ) : (
        <div className="pane-main">
          <div className="pane-bar">
            {renaming === open ? (
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault()
                  rename(open, new FormData(e.currentTarget).get("name") as string)
                }}
              >
                <input name="name" className="input" aria-label="New name" defaultValue={open} autoFocus maxLength={60} onKeyDown={(e) => e.key === "Escape" && stopRenaming()} />
                <button type="submit" className="btn">Save name</button>
                <button type="button" className="btn" onClick={stopRenaming}>Cancel</button>
              </form>
            ) : (
              <>
                <button type="button" className="btn" onClick={() => setRenaming(open)}>Rename</button>
                <button type="button" className="btn" onClick={() => remove(open)}>Move to Trash</button>
              </>
            )}
          </div>
          <textarea
            ref={text}
            key={open}
            className="notes-text"
            data-play
            aria-label={`Text of ${open}`}
            maxLength={NOTE_LIMIT}
            value={all[open]}
            onChange={(e) => keep({ ...all, [open]: e.target.value })}
            placeholder="Type here. It saves as you go."
          />
          <p className="pane-note" role="status">
            {problem || `Saved in this browser as ~/notes/${open}. ${plural(all[open].length, "character")}.`}
          </p>
        </div>
      )}
      {menu}
    </div>
  )
}
