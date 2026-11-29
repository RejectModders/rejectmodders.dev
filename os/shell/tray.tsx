"use client"

// What opens from the tray: volume, a network that is openly pretend, the
// notification centre and the calendar.
import dynamic from "next/dynamic"
import { useEffect, useState } from "react"
import { Icon } from "../icons"
import { clearNotices, dismiss, markRead, notify, useNotices, type Notice } from "../notify"
import { OPTIONS, type Prefs } from "../options"
import { setPrefs, usePrefs } from "../prefs"
import { openSettings } from "../settings-section"
import { play } from "../sound"
import { formatTime } from "../time"
import { wm } from "../wm/store"

const NETWORKS = ["RejectNet", "Pretty Fly For A WiFi", "LAN Before Time", "404 Network Not Found"]

export function NetworkPanel() {
  const [joined, setJoined] = useState(NETWORKS[0])
  return (
    <>
      <h2>Pretend network</h2>
      <ul className="flyout-list">
        {NETWORKS.map((name) => (
          <li key={name}>
            <button
              type="button"
              aria-pressed={name === joined}
              onClick={() => {
                if (name === joined) return
                setJoined(name)
                notify("Network", `Joined ${name}. Nothing changed, which is the point.`)
              }}
            >
              <Icon name="wifi" size={14} />
              {name}
            </button>
          </li>
        ))}
      </ul>
      <p className="muted">This is decoration. RejectOS does not look at your real connection.</p>
    </>
  )
}

/** The volume slider, shared with Settings. */
export function Volume() {
  const { volume, sound } = usePrefs()
  const steps = [...OPTIONS.volume].map(Number).sort((a, b) => a - b)
  return (
    <div className="volume">
      <label>
        <span>RejectOS volume</span>
        <input
          type="range"
          min={steps[0]}
          max={steps.at(-1)}
          step={steps[1] - steps[0]}
          value={volume}
          onChange={(e) => {
            setPrefs({ volume: e.target.value as Prefs["volume"], sound: "on" })
            play("move")
          }}
        />
        <output>{sound === "off" ? "off" : `${volume}%`}</output>
      </label>
      <div className="row">
        <button type="button" className="btn" aria-pressed={sound === "off"} onClick={() => setPrefs({ sound: sound === "off" ? "on" : "off" })}>Mute</button>
        <button type="button" className="btn" onClick={() => play("win")}>Test sound</button>
      </div>
    </div>
  )
}

export function VolumePanel() {
  return (
    <>
      <h2>Volume</h2>
      <Volume />
      <p className="muted">For the beeps RejectOS makes. Your computer&apos;s volume and the music player are not touched.</p>
    </>
  )
}

export function NoticeRow({ notice, onLeave }: { notice: Notice; onLeave?: () => void }) {
  const { clock } = usePrefs()
  return (
    <>
      <div>
        <strong>{notice.title}</strong>
        <p>{notice.body}</p>
        <small>{formatTime(new Date(notice.at), clock)}</small>
      </div>
      {notice.href?.startsWith("https://") ? (
        <a className="btn" href={notice.href} target="_blank" rel="noopener noreferrer" onClick={() => dismiss(notice.id)}>Open<span className="sr-only"> (opens in a new tab)</span></a>
      ) : notice.href && (
        <button type="button" className="btn" onClick={() => { onLeave?.(); dismiss(notice.id); wm.go(notice.href!) }}>Open</button>
      )}
      <button type="button" className="win-btn" aria-label={`Dismiss ${notice.title}`} onClick={() => dismiss(notice.id)}>
        <Icon name="close" size={12} />
      </button>
    </>
  )
}

export function NoticePanel({ onLeave }: { onLeave: () => void }) {
  const notices = useNotices()
  const { toasts } = usePrefs()
  useEffect(() => void markRead(), [notices])
  return (
    <>
      <h2>Notifications</h2>
      {notices.length ? (
        <ul className="notices">
          {notices.map((n) => (
            <li key={n.id}><NoticeRow notice={n} onLeave={onLeave} /></li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing new.</p>
      )}
      <div className="row">
        <button type="button" className="btn" disabled={!notices.length} onClick={clearNotices}>Clear all</button>
        <button type="button" className="btn" aria-pressed={toasts === "off"} onClick={() => setPrefs({ toasts: toasts === "off" ? "on" : "off" })}>Do not disturb</button>
        <button type="button" className="btn" onClick={() => { onLeave(); openSettings("sound") }}>Settings</button>
      </div>
    </>
  )
}

const Calendar = dynamic(() => import("../apps/clock").then((m) => m.Calendar), { ssr: false, loading: () => <p className="muted">Loading</p> })

export function CalendarPanel({ onLeave }: { onLeave: () => void }) {
  return (
    <>
      <Calendar />
      <button type="button" className="btn" onClick={() => { onLeave(); wm.go("/clock") }}>Open Clock</button>
    </>
  )
}
