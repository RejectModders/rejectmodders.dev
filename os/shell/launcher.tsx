"use client"

import { useEffect, useId, useMemo, useRef, useState } from "react"
import type { LauncherEntry } from "@/lib/registry"
import { Icon } from "../icons"
import { useOs, wm } from "../wm/store"

/** Every query word must match; names beat paths beat keywords. */
export function score(entry: LauncherEntry, words: string[]) {
  let total = 0
  const name = entry.name.toLowerCase()
  const path = entry.path.toLowerCase()
  for (const w of words) {
    if (name.startsWith(w)) total += 100
    else if (name.includes(w)) total += 60
    else if (path.includes(w)) total += 40
    else if (entry.keywords.includes(w)) total += 10
    else return 0
  }
  return total - entry.path.length / 100
}

export function Launcher({ index }: { index: LauncherEntry[] }) {
  const open = useOs((s) => s.launcher)
  const wins = useOs((s) => s.wins)
  const dialog = useRef<HTMLDialogElement>(null)
  const returnTo = useRef<Element | null>(null)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)
  const listId = useId()

  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      returnTo.current = document.activeElement
      d.showModal()
    } else if (!open && d.open) d.close()
  }, [open])

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) {
      const running = wins.map((w) => ({ href: w.href, name: w.name, path: w.path, icon: w.icon, kind: "Open window", keywords: "" }))
      const apps = index.filter((e) => e.kind === "App" && !wins.some((w) => w.href === e.href))
      return [...running, ...apps]
    }
    return index
      .map((e) => ({ e, s: score(e, words) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((x) => x.e)
  }, [query, index, wins])

  function choose(entry: LauncherEntry | undefined) {
    if (!entry) return
    returnTo.current = null
    // Close first, so the dialog hands focus back before the window takes it.
    dialog.current?.close()
    wm.setLauncher(false)
    wm.go(entry.href)
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault()
      wm.setLauncher(false)
      return
    }
    const n = results.length
    if (!n) return
    if (e.key === "ArrowDown") setActive((a) => (a + 1) % n)
    else if (e.key === "ArrowUp") setActive((a) => (a - 1 + n) % n)
    else if (e.key === "Home") setActive(0)
    else if (e.key === "End") setActive(n - 1)
    else if (e.key === "Enter") choose(results[active])
    else return
    e.preventDefault()
  }

  return (
    <dialog
      ref={dialog}
      className="launcher"
      aria-label="Search apps and pages"
      onClose={() => {
        wm.setLauncher(false)
        setQuery("")
        setActive(0)
        ;(returnTo.current as HTMLElement | null)?.focus?.()
      }}
      onClick={(e) => e.target === e.currentTarget && wm.setLauncher(false)}
    >
      <div className="launcher-box">
        <label className="launcher-field">
          <Icon name="search" size={18} />
          <span className="sr-only">Search apps and pages</span>
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
            aria-autocomplete="list"
            placeholder="Search apps, projects, games"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
          />
          <kbd>Esc</kbd>
        </label>
        <ul id={listId} role="listbox" aria-label="Results" className="launcher-list">
          {results.map((r, i) => (
            <li
              key={`${r.kind}${r.href}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setActive(i)}
              onClick={() => choose(r)}
            >
              <Icon name={r.icon} size={18} />
              <span className="launcher-name">{r.name}</span>
              <span className="launcher-path">{r.path}</span>
              <span className="launcher-kind">{r.kind}</span>
            </li>
          ))}
          {!results.length && <li className="launcher-empty">Nothing matches. Try a project or app name.</li>}
        </ul>
      </div>
    </dialog>
  )
}
