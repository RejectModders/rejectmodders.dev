"use client"

// The terminal window: tabs, appearance settings and one session per tab, all
// sharing the same disk. The server rendered transcript shows until the
// shell is live.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Icon } from "../../icons"
import { Menu } from "../../menu"
import { notes as savedNotes, type Notes } from "../../notes"
import { load, save, STORAGE } from "../../storage"
import { HOME, lookup, type FsNode } from "../../term/fs"
import { useOs, wm } from "../../wm/store"
import { Session, type Look } from "./session"

const SCHEMES = ["signal", "amber", "green", "paper"]
const NOTES = `${HOME}/notes`

const readLook = () => apply({ size: 14, scheme: "signal" }, (load(STORAGE.terminal) ?? {}) as Partial<Look>)

function apply(look: Look, change: Partial<Look>): Look {
  return {
    size: typeof change.size === "number" ? Math.max(11, Math.min(22, Math.round(change.size))) : look.size,
    scheme: change.scheme && SCHEMES.includes(change.scheme) ? change.scheme : look.scheme,
  }
}

const notesIn = (root: FsNode): Notes =>
  Object.fromEntries(Object.entries(lookup(root, NOTES).node?.children ?? {}).flatMap(([name, n]) => (n.children ? [] : [[name, n.text ?? ""]])))

/** Replaces what ~/notes holds with the saved notes. */
function fill(root: FsNode) {
  const home = lookup(root, HOME).node!.children!
  const folder = (home.notes ??= { children: {}, owner: "liam", mode: 0o755, mtime: home["about.md"].mtime })
  folder.children = Object.fromEntries(
    Object.entries(savedNotes.get()).map(([name, text]) => [name, folder.children?.[name]?.text === text ? folder.children[name] : { text, owner: "liam" as const, mode: 0o644, mtime: new Date().toISOString() }]),
  )
}

/** The disk for this window: the site's files with the visitor's own notes. */
function mount(files: FsNode) {
  const root = structuredClone(files)
  fill(root)
  return root
}

function Emulator({ files, version }: { files: FsNode; version: string }) {
  const [root] = useState(() => mount(files))
  const notes = useRef(JSON.stringify(notesIn(root)))
  const [look, setLook] = useState(readLook)
  const current = useRef(look)
  const [tabs, setTabs] = useState([{ id: 1, title: "liam@rejectos:~" }])
  const [active, setActive] = useState(1)
  const next = useRef(2)
  const gear = useRef<HTMLButtonElement>(null)
  const [menuAt, setMenuAt] = useState<{ x: number; y: number } | null>(null)

  function change(patch: Partial<Look>) {
    current.current = apply(current.current, patch)
    setLook(current.current)
    save(STORAGE.terminal, current.current)
    return current.current
  }

  function keepNotes() {
    const now = notesIn(root)
    const text = JSON.stringify(now)
    if (text === notes.current) return
    notes.current = text
    savedNotes.set(now)
  }

  // The Notes app and the Trash change the same notes while a terminal is open.
  useEffect(() => {
    const sync = () => {
      if (JSON.stringify(savedNotes.get()) === notes.current) return
      fill(root)
      notes.current = JSON.stringify(notesIn(root))
    }
    sync()
    return savedNotes.subscribe(sync)
  }, [root])

  function addTab() {
    const id = next.current++
    setTabs((t) => [...t, { id, title: "liam@rejectos:~" }])
    setActive(id)
  }

  function closeTab(id: number) {
    const left = tabs.filter((t) => t.id !== id)
    if (!left.length) return wm.close("/terminal")
    setTabs(left)
    if (id === active) setActive(left[Math.max(0, tabs.findIndex((t) => t.id === id) - 1)].id)
  }

  function openMenu() {
    const r = gear.current?.getBoundingClientRect()
    if (r) setMenuAt({ x: r.right - 220, y: r.bottom + 2 })
  }

  return (
    <div className="tty" data-scheme={look.scheme} style={{ fontSize: look.size }}>
      <h1 className="sr-only">Terminal</h1>
      <div className="tty-tabs" role="group" aria-label="Terminal tabs">
        <div className="tty-tablist">
          {tabs.map((t, i) => (
            <span key={t.id} className="tty-tab" data-on={t.id === active || undefined}>
              <button type="button" aria-current={t.id === active ? "true" : undefined} onClick={() => setActive(t.id)}>
                {i + 1}: {t.title}
              </button>
              <button type="button" aria-label={`Close tab ${i + 1}`} onClick={() => closeTab(t.id)}>
                <Icon name="close" size={12} />
              </button>
            </span>
          ))}
        </div>
        <button type="button" className="tty-tool" aria-label="New tab" title="New tab" onClick={addTab}>
          +
        </button>
        <button ref={gear} type="button" className="tty-tool" aria-label="Terminal settings" title="Terminal settings" aria-haspopup="menu" aria-expanded={Boolean(menuAt)} onClick={openMenu}>
          <Icon name="sliders" size={14} />
        </button>
      </div>
      {tabs.map((t) => (
        <Session
          key={t.id}
          root={root}
          version={version}
          active={t.id === active}
          look={look}
          onLook={change}
          onTitle={(title) => setTabs((all) => all.map((x) => (x.id === t.id ? { ...x, title } : x)))}
          onExit={() => closeTab(t.id)}
          onFiles={keepNotes}
        />
      ))}
      {menuAt && (
        <Menu
          label="Terminal settings"
          at={menuAt}
          returnFocus={gear}
          onClose={() => setMenuAt(null)}
          items={[
            { label: "Bigger text", onSelect: () => change({ size: current.current.size + 1 }) },
            { label: "Smaller text", onSelect: () => change({ size: current.current.size - 1 }) },
            ...SCHEMES.map((scheme, i) => ({
              label: `Colours: ${scheme}`,
              checked: look.scheme === scheme,
              onSelect: () => change({ scheme }),
              separatorBefore: i === 0,
            })),
          ]}
        />
      )}
    </div>
  )
}

export function Terminal({ files, version, children }: { files: FsNode; version: string; children: ReactNode }) {
  const ready = useOs((s) => s.ready)
  return ready ? <Emulator files={files} version={version} /> : <>{children}</>
}
