"use client"

// The start menu: search at the top, every app and game below it, and the
// power buttons along the bottom. Ctrl+K opens it too.
import { useEffect, useId, useMemo, useRef, useState } from "react"
import { launcherIndex, type LauncherEntry } from "@/lib/registry"
import { Icon, type IconName } from "../icons"
import { useOs, wm } from "../wm/store"
import { powerItems } from "./power-items"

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

const byName = (a: LauncherEntry, b: LauncherEntry) => a.name.localeCompare(b.name)
const POWER_ICONS: IconName[] = ["lock", "moon", "reload", "power"]

export function Launcher() {
  const open = useOs((s) => s.launcher)
  const wins = useOs((s) => s.wins)
  const picking = useOs((s) => s.picking)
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

  /** The list in groups: search results alone, or everything there is. */
  const groups = useMemo((): [string, LauncherEntry[]][] => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (words.length) {
      const found = launcherIndex
        .map((e) => ({ e, s: score(e, words) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 12)
        .map((x) => x.e)
      return [["Results", found]]
    }
    const running = wins.map((w) => ({ href: w.href, name: w.name, path: w.path, icon: w.icon, kind: "Open window", keywords: "" }))
    const all: [string, LauncherEntry[]][] = [
      ["Open windows", running],
      ["Apps", launcherIndex.filter((e) => e.kind === "App").sort(byName)],
      ["Games", launcherIndex.filter((e) => e.kind === "Games").sort(byName)],
    ]
    return all.filter(([, list]) => list.length)
  }, [query, wins])
  const results = groups.flatMap(([, list]) => list)

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" })
  }, [active, open, listId])

  function leave() {
    returnTo.current = null
    // Close first, so the dialog hands focus back before anything else takes it.
    dialog.current?.close()
    wm.setLauncher(false)
  }

  function choose(entry: LauncherEntry | undefined) {
    if (!entry) return
    leave()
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

  // Where each group starts in the flat list the arrows walk.
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, [, list]) => n + list.length, 0))

  return (
    <dialog
      ref={dialog}
      className="launcher"
      aria-label="Search apps and pages"
      onClose={() => {
        // Dismissed without a choice: no second app is wanted after all.
        if (returnTo.current) wm.cancelPick()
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
            placeholder={picking ? "Choose a second app" : "Search apps, projects, games"}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
          />
          <kbd>Esc</kbd>
        </label>
        <div id={listId} role="listbox" aria-label="Results" className="launcher-list">
          {groups.map(([title, list], g) => (
            <div key={title} role="group" aria-label={title}>
              {!query && <p aria-hidden="true">{title}</p>}
              <ul role="presentation">
                {list.map((r, n) => {
                  const i = starts[g] + n
                  return (
                    <li key={`${r.kind}${r.href}`} id={`${listId}-${i}`} role="option" aria-selected={i === active} onPointerMove={() => setActive(i)} onClick={() => choose(r)}>
                      <Icon name={r.icon} size={18} />
                      <span className="launcher-name">{r.name}</span>
                      <span className="launcher-path">{r.path}</span>
                      <span className="launcher-kind">{r.kind}</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
          {!results.length && <p className="launcher-empty">Nothing matches. Try a project or app name.</p>}
        </div>
        <div className="launcher-foot" role="group" aria-label="Power">
          {powerItems().map((item, i) => (
            <button
              key={item.label}
              type="button"
              className="st-btn"
              onClick={() => {
                leave()
                wm.cancelPick()
                item.onSelect()
              }}
            >
              <Icon name={POWER_ICONS[i]} size={16} />
              {item.label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}
