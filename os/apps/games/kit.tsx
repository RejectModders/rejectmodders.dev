"use client"

// What every game board shares: the score bar, choices, a roving keyboard
// grid, swipes, the clock and best scores.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { keyDir, type Dir } from "../../games/grid"
import { readBest, submitScore } from "../../scores"
import "./games.css"

export function GameBar({ stats, children }: { stats: [string, ReactNode][]; children: ReactNode }) {
  return (
    <div className="g-bar">
      <dl className="g-stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="g-actions">{children}</div>
    </div>
  )
}

export function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <label className="g-choice">
      <span className="sr-only">{label}</span>
      <select className="select" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>{text}</option>
        ))}
      </select>
    </label>
  )
}

export const Status = ({ children }: { children: ReactNode }) => <p className="g-status" role="status">{children}</p>

/** Arrows move around a grid of buttons; only one of them is in the Tab order. */
export function useRovingGrid(cols: number, count: number) {
  const [active, setActive] = useState(0)
  const at = Math.min(active, count - 1)
  return (index: number) => ({
    tabIndex: index === at ? 0 : -1,
    "data-play": index === at ? true : undefined,
    onFocus: () => setActive(index),
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      const x = index % cols
      let next = index
      if (e.key === "ArrowLeft") next = x > 0 ? index - 1 : index
      else if (e.key === "ArrowRight") next = x < cols - 1 && index + 1 < count ? index + 1 : index
      else if (e.key === "ArrowUp") next = index - cols >= 0 ? index - cols : index
      else if (e.key === "ArrowDown") next = index + cols < count ? index + cols : index
      else if (e.key === "Home") next = index - x
      else if (e.key === "End") next = Math.min(count - 1, index - x + cols - 1)
      else return
      e.preventDefault()
      ;(e.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus()
    },
  })
}

/** Arrow keys or WASD as a direction, ignoring shortcuts. */
export function onDirKey(go: (dir: Dir) => void) {
  return (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return
    const dir = keyDir(e.key)
    if (!dir) return
    e.preventDefault()
    go(dir)
  }
}

/** Pointer handlers that turn a flick into a direction. Pair with touch-action: none. */
export function useSwipe(go: (dir: Dir) => void) {
  const from = useRef<[number, number] | null>(null)
  return {
    onPointerDown: (e: PointerEvent) => (from.current = [e.clientX, e.clientY]),
    onPointerMove: (e: PointerEvent) => {
      if (!from.current) return
      const dx = e.clientX - from.current[0]
      const dy = e.clientY - from.current[1]
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
      from.current = null
      go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up")
    },
    onPointerUp: () => (from.current = null),
    onPointerCancel: () => (from.current = null),
  }
}

/** On screen arrows, for fingers that would rather press than swipe. */
export function DirPad({ onDir, keys = ["up", "left", "down", "right"] }: { onDir: (dir: Dir) => void; keys?: Dir[] }) {
  const glyph: Record<Dir, string> = { up: "↑", down: "↓", left: "←", right: "→" }
  return (
    <div className="g-pad" data-keys={keys.length}>
      {keys.map((k) => (
        <button key={k} type="button" className="btn" data-dir={k} aria-label={`Move ${k}`} onClick={() => onDir(k)} style={{ gridArea: k }}>
          {glyph[k]}
        </button>
      ))}
    </div>
  )
}

/** Calls back every `ms` while it is a number. */
export function useInterval(callback: () => void, ms: number | null) {
  const latest = useRef(callback)
  useEffect(() => {
    latest.current = callback
  })
  useEffect(() => {
    if (ms === null) return
    const id = setInterval(() => latest.current(), ms)
    return () => clearInterval(id)
  }, [ms])
}

/** Whole seconds counted while running. Reset by giving the component a new key, or reset(). */
export function useSeconds(running: boolean) {
  const [seconds, setSeconds] = useState(0)
  useInterval(() => setSeconds((s) => s + 1), running ? 1000 : null)
  return [seconds, useCallback(() => setSeconds(0), [])] as const
}

export const clockText = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`

/** The saved best result, and a way to offer a new one. */
export function useBest(game: string, lowerWins = false) {
  const [best, setBest] = useState(() => readBest(game))
  const [shown, setShown] = useState(game)
  if (shown !== game) {
    setShown(game)
    setBest(readBest(game))
  }
  const offer = useCallback(
    (value: number) => {
      const beaten = submitScore(game, value, lowerWins)
      if (beaten) setBest(value)
      return beaten
    },
    [game, lowerWins],
  )
  return [best, offer] as const
}

/** Stops a moving game when the player looks away or the window is hidden. */
export function useAutoPause(pause: () => void) {
  const latest = useRef(pause)
  useEffect(() => {
    latest.current = pause
  })
  useEffect(() => {
    const away = () => document.hidden && latest.current()
    document.addEventListener("visibilitychange", away)
    // Minimising the window runs this clean up, so the game comes back paused.
    return () => {
      document.removeEventListener("visibilitychange", away)
      latest.current()
    }
  }, [])
  return {
    onBlur: (e: React.FocusEvent) => {
      if (!e.currentTarget.contains(e.relatedTarget)) latest.current()
    },
  }
}
