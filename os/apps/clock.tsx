"use client"

import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { usePrefs } from "../prefs"
import { Tabs } from "../tabs"
import { addMonths, elapsed, formatTime, longDate, monthGrid } from "../time"
import { lap, pauseTimer, resetTimer, resetWatch, startTimer, timeLeft, toggleWatch, useTimers, watchTime } from "../timers"
import { useAppFocus } from "./app-focus"
// The taskbar calendar uses this module without the app loader.
import "./utilities.css"

const TABS = [["clock", "Clock"], ["calendar", "Calendar"], ["stopwatch", "Stopwatch"], ["timer", "Timer"]] as const
type Tab = (typeof TABS)[number][0]
const ZONES = [["Missouri, where Liam is", "America/Chicago"], ["UTC", "UTC"], ["London", "Europe/London"], ["Tokyo", "Asia/Tokyo"]]

/** The time now, refreshed every `ms`. */
export function useNow(ms: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

function Face({ now }: { now: Date }) {
  const hands = [
    { turn: ((now.getHours() % 12) + now.getMinutes() / 60) * 30, length: 24, width: 5 },
    { turn: (now.getMinutes() + now.getSeconds() / 60) * 6, length: 34, width: 3 },
    { turn: now.getSeconds() * 6, length: 38, width: 1, second: true },
  ]
  return (
    <svg className="clock-face" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="48" />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="50" y1="6" x2="50" y2={i % 3 ? 9 : 13} strokeWidth="2" transform={`rotate(${i * 30} 50 50)`} />
      ))}
      {hands.map((h, i) => (
        <line key={i} className={h.second ? "second" : undefined} x1="50" y1="54" x2="50" y2={50 - h.length} strokeWidth={h.width} transform={`rotate(${h.turn} 50 50)`} />
      ))}
    </svg>
  )
}

function ClockPanel() {
  const now = useNow(1000)
  const { clock } = usePrefs()
  return (
    <div className="clock-panel">
      <Face now={now} />
      <p className="clock-big" role="timer">{formatTime(now, clock, true)}</p>
      <p className="muted">{longDate(now)}</p>
      <ul className="zones" aria-label="Elsewhere">
        {ZONES.map(([name, zone]) => (
          <li key={zone}><span>{name}</span><time>{formatTime(now, clock, false, zone)}</time></li>
        ))}
      </ul>
    </div>
  )
}

export function Calendar() {
  const today = useNow(60_000)
  const [day, setDay] = useState(() => new Date())
  const body = useRef<HTMLTableSectionElement>(null)
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString()
  const days = monthGrid(day.getFullYear(), day.getMonth())
  const away = Math.round((new Date(day.toDateString()).getTime() - new Date(today.toDateString()).getTime()) / 86_400_000)

  function go(next: Date) {
    setDay(next)
    requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus())
  }

  function keys(e: KeyboardEvent) {
    const shift = (n: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n)
    const to: Record<string, () => Date> = {
      ArrowLeft: () => shift(-1), ArrowRight: () => shift(1), ArrowUp: () => shift(-7), ArrowDown: () => shift(7),
      PageUp: () => addMonths(day, -1), PageDown: () => addMonths(day, 1),
      Home: () => shift(-day.getDay()), End: () => shift(6 - day.getDay()),
    }
    if (!to[e.key] || e.altKey || e.ctrlKey || e.metaKey) return
    e.preventDefault()
    go(to[e.key]())
  }

  return (
    <div className="clock-panel">
      <div className="month-head">
        <button type="button" className="btn" aria-label="Previous month" onClick={() => setDay(addMonths(day, -1))}>&lt;</button>
        <h2 aria-live="polite">{day.toLocaleDateString([], { month: "long", year: "numeric" })}</h2>
        <button type="button" className="btn" aria-label="Next month" onClick={() => setDay(addMonths(day, 1))}>&gt;</button>
        <button type="button" className="btn" onClick={() => setDay(new Date())}>Today</button>
      </div>
      <table className="month">
        <thead>
          <tr>{days.slice(0, 7).map((d) => <th key={d.getDay()} scope="col" abbr={d.toLocaleDateString([], { weekday: "long" })}>{d.toLocaleDateString([], { weekday: "short" })}</th>)}</tr>
        </thead>
        <tbody ref={body} onKeyDown={keys}>
          {Array.from({ length: 6 }, (_, week) => (
            <tr key={week}>
              {days.slice(week * 7, week * 7 + 7).map((d) => (
                <td key={d.toDateString()}>
                  <button
                    type="button"
                    tabIndex={same(d, day) ? 0 : -1}
                    data-outside={d.getMonth() !== day.getMonth() || undefined}
                    aria-current={same(d, today) ? "date" : undefined}
                    aria-pressed={same(d, day)}
                    aria-label={longDate(d)}
                    onClick={() => setDay(d)}
                  >
                    {d.getDate()}
                  </button>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted" role="status">
        {longDate(day)}: {away === 0 ? "today" : `${Math.abs(away)} day${Math.abs(away) === 1 ? "" : "s"} ${away > 0 ? "from now" : "ago"}`}
      </p>
    </div>
  )
}

function Stopwatch() {
  const { watch } = useTimers()
  useNow(watch.since === null ? 60_000 : 100)
  const running = watch.since !== null
  // Read on every draw, which the interval above drives.
  const time = watchTime(watch)
  return (
    <div className="clock-panel">
      <p className="clock-big" role="timer">{elapsed(time, true)}</p>
      <div className="row">
        <button type="button" className="btn btn-primary" onClick={toggleWatch}>{running ? "Stop" : time ? "Resume" : "Start"}</button>
        <button type="button" className="btn" disabled={!running} onClick={lap}>Lap</button>
        <button type="button" className="btn" onClick={resetWatch}>Reset</button>
      </div>
      <ol className="laps" aria-label="Laps">
        {watch.laps.map((t, i) => (
          <li key={watch.laps.length - i}><span>Lap {watch.laps.length - i}</span><span>{elapsed(t, true)}</span></li>
        ))}
      </ol>
    </div>
  )
}

function Timer() {
  const { timer } = useTimers()
  const [minutes, setMinutes] = useState("5")
  const [seconds, setSeconds] = useState("0")
  useNow(timer.ends === null ? 60_000 : 250)
  const left = timeLeft(timer)
  const set = (Math.min(999, Math.max(0, Number(minutes) || 0)) * 60 + Math.min(59, Math.max(0, Number(seconds) || 0))) * 1000
  const active = left > 0
  return (
    <form
      className="clock-panel"
      onSubmit={(e) => {
        e.preventDefault()
        if (timer.ends !== null) pauseTimer()
        else if (left || set) startTimer(left || set)
      }}
    >
      <p className="clock-big" role="timer">{elapsed(Math.ceil((active ? left : set) / 1000) * 1000)}</p>
      <div className="timer-set">
        <label>Minutes<input className="input" type="number" min="0" max="999" inputMode="numeric" value={minutes} disabled={active} onChange={(e) => setMinutes(e.target.value)} /></label>
        <label>Seconds<input className="input" type="number" min="0" max="59" inputMode="numeric" value={seconds} disabled={active} onChange={(e) => setSeconds(e.target.value)} /></label>
      </div>
      <div className="row">
        <button type="submit" className="btn btn-primary">{timer.ends !== null ? "Pause" : active ? "Resume" : "Start"}</button>
        <button type="button" className="btn" onClick={resetTimer}>Reset</button>
      </div>
      <p className="muted">A notification and a beep tell you when it ends, even with this window closed.</p>
    </form>
  )
}

const PANELS: Record<Tab, () => React.ReactNode> = { clock: ClockPanel, calendar: Calendar, stopwatch: Stopwatch, timer: Timer }

export default function Clock() {
  const [tab, setTab] = useState<Tab>("clock")
  const root = useRef<HTMLDivElement>(null)
  useAppFocus(root)
  const Panel = PANELS[tab]
  return (
    <div ref={root} className="clock">
      <Tabs label="Clock sections" tabs={TABS} active={tab} onChange={setTab} className="tabbed">
        <Panel />
      </Tabs>
    </div>
  )
}
