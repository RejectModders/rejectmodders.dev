"use client"

// The taskbar: start button, a button for each window with previews and a
// right click menu, search, and the tray.
import { useEffect, useRef, useState } from "react"
import { Icon, Mark, type IconName } from "../icons"
import { useContextMenu } from "../menu"
import { useNotices } from "../notify"
import { setPrefs, usePrefs, type ThemePref } from "../prefs"
import { useFlyout } from "../flyout"
import { formatDate, formatTime, statusTime } from "../time"
import { clearLayout, getState, useOs, wm, type Layout, type Win } from "../wm/store"
import { powerItems } from "./power-items"
import { Preview } from "./preview"
import { openSettings } from "../settings-section"
import { NetworkPanel, NoticePanel, VolumePanel, CalendarPanel } from "./tray"

const nextTheme: Record<ThemePref, ThemePref> = { system: "light", light: "dark", dark: "system" }
const themeIcon: Record<ThemePref, IconName> = { system: "contrast", light: "sun", dark: "moon" }
const PREVIEW_DELAY = 400

function Clock({ onClick, open, shell }: { onClick: (e: React.MouseEvent<HTMLElement>) => void; open: boolean; shell: Layout }) {
  const { clock, seconds, date } = usePrefs()
  const day = shell === "tablet"
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => {
    const tick = () => setNow(new Date())
    const first = setTimeout(tick)
    const id = setInterval(tick, seconds === "on" ? 1000 : 5000)
    return () => {
      clearTimeout(first)
      clearInterval(id)
    }
  }, [seconds])
  return (
    <button type="button" className="st-btn st-clock" aria-haspopup="dialog" aria-expanded={open} title="Calendar" onClick={onClick}>
      <time>{now ? (shell === "desktop" ? formatTime : statusTime)(now, clock, seconds === "on") : ""}</time>
      {/* A tablet always has the day beside the time; elsewhere it is a setting. */}
      {(date === "on" || day) && <span className="st-date">{now && formatDate(now, { weekday: day ? "short" : undefined, day: "numeric", month: "short" })}</span>}
      <span className="sr-only">, open the calendar</span>
    </button>
  )
}

function windowItems(w: Win) {
  const desktop = getState().layout === "desktop"
  return [
    { label: w.min ? "Restore" : "Switch to", onSelect: () => wm.focus(w.href) },
    { label: "Minimise", disabled: w.min, onSelect: () => wm.minimise(w.href) },
    { label: w.mode === "max" ? "Unmaximise" : "Maximise", disabled: !desktop && w.mode === "normal", onSelect: () => wm.setMode(w.href, "max") },
    { label: "Close window", onSelect: () => wm.close(w.href), separatorBefore: true },
    { label: "Close all windows", onSelect: () => wm.closeAll() },
  ]
}

export function StatusLine() {
  const layout = useOs((s) => s.layout)
  const touch = layout !== "desktop"
  const wins = useOs((s) => s.wins)
  const stack = useOs((s) => s.stack)
  const prefs = usePrefs()
  const unread = useNotices().filter((n) => !n.read).length
  const flyout = useFlyout()
  const [menu, openMenu] = useContextMenu("Taskbar")
  const [peek, setPeek] = useState<{ href: string; anchor: HTMLElement } | null>(null)
  const peekTimer = useRef(0)
  const top = stack.at(-1)
  const row = useRef<HTMLElement>(null)
  const front = wins.find((w) => w.href === top && !w.min)?.href
  // However many windows are open, the front one's button is in view.
  useEffect(() => {
    row.current?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [front, wins.length])
  // A window restored from a saved layout has no player until it is shown.
  const music = wins.find((w) => w.app === "music" && w.node)
  const musicShown = Boolean(music && !music.min && music.href === top)
  const silent = prefs.sound === "off" || prefs.volume === "0"

  function look(href: string, anchor: HTMLElement) {
    clearTimeout(peekTimer.current)
    if (prefs.previews === "off") return
    peekTimer.current = window.setTimeout(() => setPeek({ href, anchor }), PREVIEW_DELAY)
  }
  function lookAway() {
    clearTimeout(peekTimer.current)
    setPeek(null)
  }
  useEffect(() => () => clearTimeout(peekTimer.current), [])
  const peeked = peek && wins.find((w) => w.href === peek.href)

  const tray = (name: string, label: string, icon: IconName, more?: React.ReactNode) => (
    <button type="button" className={`st-btn st-${name}`} aria-label={label} title={label} aria-haspopup="dialog" aria-expanded={flyout.open === name} onClick={flyout.toggle(name)}>
      <Icon name={icon} size={16} />
      {more}
    </button>
  )

  const clock = <Clock open={flyout.open === "calendar"} onClick={flyout.toggle("calendar")} shell={layout} />

  return (
    <footer
      className="status"
      aria-label={touch ? "Status bar" : "Taskbar"}
      onContextMenu={(e) => {
        if (touch || (e.target as Element).closest(".st-tab, .flyout")) return
        openMenu(e, [
          { label: "Task Manager", onSelect: () => wm.go("/tasks") },
          { label: "Show desktop", disabled: !wins.length, onSelect: () => wm.minimiseAll() },
          { label: "Close all windows", disabled: !wins.length, onSelect: () => wm.closeAll() },
          { label: "Forget saved windows", onSelect: clearLayout },
          { label: "Taskbar settings", onSelect: () => openSettings("desktop"), separatorBefore: true },
        ])
      }}
    >
      {touch && clock}
      <button type="button" className="st-btn st-mark" onClick={() => wm.setLauncher(true)} aria-label="RejectOS menu, search apps" aria-haspopup="dialog">
        <Mark size={18} />
        <span className="st-label">RejectOS</span>
      </button>
      <nav
        ref={row}
        className="st-tabs"
        aria-label="Open windows"
        onPointerLeave={lookAway}
        // The row has no scrollbar, so an ordinary mouse wheel moves it.
        onWheel={(e) => (e.currentTarget.scrollLeft += e.deltaY)}
      >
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
                  onClick={() => {
                    lookAway()
                    if (focused) wm.minimise(w.href)
                    else wm.focus(w.href)
                  }}
                  onPointerEnter={(e) => e.pointerType === "mouse" && look(w.href, e.currentTarget)}
                  onFocus={(e) => e.currentTarget.matches(":focus-visible") && look(w.href, e.currentTarget)}
                  onBlur={lookAway}
                  onKeyDown={(e) => e.key === "Escape" && lookAway()}
                  onContextMenu={(e) => {
                    lookAway()
                    openMenu(e, windowItems(w))
                  }}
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
          className="st-btn st-music"
          data-on={music ? true : undefined}
          aria-label={music ? "Music player is on" : "Open Music"}
          title={music ? "Music player" : "Music"}
          aria-haspopup={music ? "menu" : undefined}
          onClick={(e) =>
            music
              ? openMenu(e, [
                  musicShown
                    ? { label: "Minimise player", onSelect: () => wm.minimise(music.href) }
                    : { label: "Show player", onSelect: () => wm.focus(music.href) },
                  { label: "Stop music and close", onSelect: () => wm.close(music.href) },
                ])
              : wm.go("/music")
          }
        >
          <Icon name="music" size={16} />
        </button>
        {tray("network", "Network (decoration)", "wifi")}
        {tray("volume", silent ? "RejectOS sounds are off" : `RejectOS volume ${prefs.volume} percent`, silent ? "mute" : "volume")}
        <button
          type="button"
          className="st-btn st-theme"
          aria-label={`Theme: ${prefs.theme}. Switch to ${nextTheme[prefs.theme]}`}
          title={`Theme: ${prefs.theme}`}
          onClick={() => setPrefs({ theme: nextTheme[prefs.theme] })}
        >
          <Icon name={themeIcon[prefs.theme]} size={16} />
        </button>
        {tray("notices", unread ? `Notifications, ${unread} new` : "Notifications", "bell", unread > 0 && <span className="st-badge" aria-hidden="true">{unread}</span>)}
        {!touch && clock}
        <button
          type="button"
          className="st-btn st-power"
          aria-label="Power"
          title="Power"
          aria-haspopup="menu"
          onClick={(e) => openMenu(e, [...powerItems(), { label: "Settings", onSelect: () => wm.go("/settings"), separatorBefore: true }])}
        >
          <Icon name="power" size={16} />
        </button>
      </div>
      {flyout.render({
        network: ["Network", <NetworkPanel key="n" />],
        volume: ["Volume", <VolumePanel key="v" />],
        notices: ["Notifications", <NoticePanel key="b" onLeave={flyout.close} />],
        calendar: ["Calendar", <CalendarPanel key="c" onLeave={flyout.close} />],
      })}
      {peek && peeked && !flyout.open && <Preview win={peeked} anchor={peek.anchor} />}
      {menu}
    </footer>
  )
}
