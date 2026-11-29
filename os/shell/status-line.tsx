"use client"

import { useEffect, useRef, useState } from "react"
import { Icon, Mark, type IconName } from "../icons"
import { Menu } from "../menu"
import { setPrefs, usePrefs, type ThemePref } from "../prefs"
import { clearLayout, getState, useOs, wm } from "../wm/store"

const nextTheme: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" }
const themeIcon: Record<ThemePref, IconName> = { system: "contrast", light: "sun", dark: "moon" }

function Clock() {
  const [now, setNow] = useState("")
  useEffect(() => {
    const tick = () => setNow(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }))
    tick()
    const id = setInterval(tick, 15000)
    return () => clearInterval(id)
  }, [])
  return <time className="st-clock">{now}</time>
}

/** Restart plays the boot log when it is turned on in Settings. */
export function restart() {
  wm.setRebooting(true)
}

export function StatusLine() {
  const wins = useOs((s) => s.wins)
  const stack = useOs((s) => s.stack)
  const prefs = usePrefs()
  const power = useRef<HTMLButtonElement>(null)
  const [powerAt, setPowerAt] = useState<{ x: number; y: number } | null>(null)
  const top = stack.at(-1)

  function openPower() {
    const r = power.current?.getBoundingClientRect()
    if (r) setPowerAt({ x: r.right - 200, y: r.top - 8 - 4 * 36 })
  }

  return (
    <footer className="status" aria-label="Status line">
      <button type="button" className="st-btn st-mark" onClick={() => wm.setLauncher(true)} aria-label="RejectOS menu, search apps">
        <Mark size={18} />
        <span className="st-label">RejectOS</span>
      </button>
      <nav className="st-tabs" aria-label="Open windows">
        <ul>
          {wins.map((w, i) => {
            const focused = w.href === top && !w.min
            return (
              <li key={w.href}>
                <button
                  type="button"
                  className="st-tab"
                  aria-current={focused ? "page" : undefined}
                  data-min={w.min || undefined}
                  title={w.path}
                  onClick={() => (focused ? wm.minimise(w.href) : wm.focus(w.href))}
                >
                  <span className="st-num" aria-hidden="true">{i + 1}</span>
                  <span>{w.name}</span>
                  {w.min && <span className="sr-only"> (minimised)</span>}
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
      <button type="button" className="st-btn st-search" onClick={() => wm.setLauncher(true)}>
        <Icon name="search" size={16} />
        <span>Search</span>
        <kbd>Ctrl K</kbd>
      </button>
      <div className="st-tray">
        <button
          type="button"
          className="st-btn"
          aria-label={`Theme: ${prefs.theme}. Switch to ${nextTheme[prefs.theme]}`}
          title={`Theme: ${prefs.theme}`}
          onClick={() => setPrefs({ theme: nextTheme[prefs.theme] })}
        >
          <Icon name={themeIcon[prefs.theme]} size={16} />
        </button>
        <button
          type="button"
          className="st-btn"
          aria-pressed={prefs.motion === "reduce"}
          aria-label="Reduce motion"
          title="Reduce motion"
          onClick={() => setPrefs({ motion: prefs.motion === "reduce" ? "system" : "reduce" })}
        >
          <Icon name={prefs.motion === "reduce" ? "play" : "pause"} size={16} />
        </button>
        <button type="button" className="st-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts" onClick={() => wm.setShortcuts(true)}>
          <Icon name="keyboard" size={16} />
        </button>
        <Clock />
        <button
          ref={power}
          type="button"
          className="st-btn"
          aria-label="Power"
          aria-haspopup="menu"
          aria-expanded={Boolean(powerAt)}
          onClick={openPower}
        >
          <Icon name="power" size={16} />
        </button>
      </div>
      {powerAt && (
        <Menu
          label="Power"
          at={powerAt}
          returnFocus={power}
          onClose={() => setPowerAt(null)}
          items={[
            { label: "Restart", onSelect: restart },
            { label: "Close all windows", onSelect: () => getState().wins.forEach((w) => wm.close(w.href)) },
            { label: "Forget saved windows", onSelect: clearLayout },
            { label: "Settings", onSelect: () => wm.go("/settings"), separatorBefore: true },
          ]}
        />
      )}
    </footer>
  )
}
