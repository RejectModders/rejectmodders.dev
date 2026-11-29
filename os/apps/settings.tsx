"use client"

import Link from "next/link"
import { useRef, useState, type CSSProperties, type ReactNode } from "react"
import { Confirm } from "../confirm"
import { found } from "../found"
import { notes } from "../notes"
import { notify } from "../notify"
import { OPTIONS, type Prefs } from "../options"
import { pictures, wallpaperImage } from "../pictures"
import { prefKey, resetPrefs, setPrefs, usePrefs } from "../prefs"
import { kilobytes } from "../processes"
import { SECTIONS, showSection, useSection, type Section } from "../settings-section"
import { resetIcons } from "../shell/icon-positions"
import { powerItems } from "../shell/power-items"
import { SHORTCUTS } from "../shell/shortcuts"
import { Volume } from "../shell/tray"
import { Wallpaper } from "../shell/wallpaper"
import { save, STORAGE } from "../storage"
import { Tabs } from "../tabs"
import { trash } from "../trash"
import { clearLayout, eraseEverything, wm } from "../wm/store"
import { ComputerFacts, VersionUnlock } from "./about-computer"
import { useAppFocus } from "./app-focus"

/** One preference as a row of radio buttons. */
function Choose<K extends keyof Prefs>({ pref, legend, hint, labels, only, art }: {
  pref: K
  legend: string
  hint?: string
  /** The options in the order shown. */
  labels: [Prefs[K], string][]
  /** Leaves out options this visitor does not have yet. */
  only?: (value: Prefs[K]) => boolean
  art?: (value: Prefs[K]) => ReactNode
}) {
  const prefs = usePrefs()
  return (
    <fieldset className="field">
      <legend>{legend}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="options" data-art={art ? true : undefined}>
        {labels.filter(([v]) => only?.(v) ?? true).map(([value, label]) => (
          <label key={value}>
            <input type="radio" name={pref} value={value} checked={prefs[pref] === value} onChange={() => setPrefs({ [pref]: value })} />
            {art?.(value)}
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

type Switch = { [K in keyof Prefs]: Prefs[K] extends "on" | "off" ? K : never }[keyof Prefs]

/** An on or off preference. */
function Toggle({ pref, label }: { pref: Switch; label: string }) {
  const prefs = usePrefs()
  return (
    <label className="toggle">
      <input type="checkbox" checked={prefs[pref] === "on"} onChange={(e) => setPrefs({ [pref]: e.target.checked ? "on" : "off" })} />
      {label}
    </label>
  )
}

const Group = ({ legend, hint, children }: { legend: string; hint?: string; children: ReactNode }) => (
  <fieldset className="field">
    <legend>{legend}</legend>
    {hint && <p className="hint">{hint}</p>}
    <div className="row">{children}</div>
  </fieldset>
)

function Appearance() {
  const unlocked = found.use()
  const picture = wallpaperImage.use()
  return (
    <>
      <Choose pref="theme" legend="Theme" hint="System follows your device's light or dark setting." labels={[["system", "System"], ["light", "Light"], ["dark", "Dark"]]} />
      <Choose
        pref="accent"
        legend="Accent colour"
        labels={[["signal", "Signal red"], ["amber", "Amber"], ["green", "Green"], ["blue", "Blue"], ["violet", "Violet"], ["pink", "Pink"]]}
        art={(value) => <span className="swatch-dot" data-accent={value} aria-hidden="true" />}
      />
      <Choose
        pref="wallpaper"
        legend="Wallpaper"
        hint={picture ? undefined : "To use your own, draw it in Paint, then choose Set as wallpaper in Pictures."}
        labels={[["signal", "Signal"], ["plain", "Plain"], ["blueprint", "Blueprint"], ["dusk", "Dusk"], ["weave", "Weave"], ["picture", "Your picture"], ["arcade", "Arcade"]]}
        only={(v) => (v === "picture" ? Boolean(picture) : v === "arcade" ? unlocked.includes("arcade") : true)}
        art={(value) => (
          <span className="paper-thumb" data-paper={value} style={value === "picture" ? ({ "--wall": `url(${picture})` } as CSSProperties) : undefined} aria-hidden="true">
            <Wallpaper />
          </span>
        )}
      />
      <Choose pref="icons" legend="Icon size" hint="The desktop and home screen icons." labels={[["small", "Small"], ["medium", "Medium"], ["large", "Large"]]} />
      <Choose pref="text" legend="Text size" hint="The reading text inside pages and the resume." labels={[["normal", "Normal"], ["large", "Large"], ["larger", "Larger"]]} />
    </>
  )
}

function Desktop() {
  return (
    <>
      <Group legend="Desktop">
        <Toggle pref="desktop" label="Show desktop icons" />
      </Group>
      <Choose pref="open" legend="Open icons and files with" hint="With a mouse. Touch and the keyboard always open with one tap or Enter." labels={[["double", "Double click"], ["single", "Single click"]]} />
      <Group legend="Taskbar">
        <Toggle pref="previews" label="Show window previews" />
      </Group>
      <Group legend="Windows and icons" hint="RejectOS remembers where your windows and icons were. It is stored only in this browser.">
        <Toggle pref="restore" label="Bring windows back next time" />
        <button type="button" className="btn" onClick={() => { clearLayout(); wm.announce("Saved windows forgotten") }}>Forget saved windows</button>
        <button type="button" className="btn" onClick={() => { resetIcons(); wm.announce("Icons put back") }}>Reset icon positions</button>
      </Group>
    </>
  )
}

function PowerSettings() {
  return (
    <>
      <Choose pref="motion" legend="Motion" hint="Reduce stops the wallpaper and every animation. Your device's reduced motion setting always wins." labels={[["system", "System"], ["reduce", "Reduce"]]} />
      <Choose pref="boot" legend="Boot screen" hint="When the home page shows the startup screen. Any key or click skips it." labels={[["always", "Every visit"], ["session", "Once per session"], ["off", "Off"]]} />
      <Choose pref="saver" legend="Screensaver" hint="Starts after this long with no input. Any key or click wakes RejectOS." labels={[["off", "Never"], ["1", "1 minute"], ["5", "5 minutes"], ["10", "10 minutes"], ["30", "30 minutes"]]} />
      <Group legend="Power" hint="The lock screen needs no password: press Enter.">
        <Toggle pref="bootLog" label="Show the boot log on restart" />
        {powerItems().map((item) => (
          <button key={item.label} type="button" className="btn" onClick={item.onSelect}>{item.label}</button>
        ))}
      </Group>
    </>
  )
}

function SoundSettings() {
  return (
    <>
      <Group legend="Sound" hint="The short beeps RejectOS makes, mostly in games.">
        <Volume />
      </Group>
      <Group legend="Notifications">
        <Toggle pref="toasts" label="Pop up new notifications" />
        <button type="button" className="btn" onClick={() => notify("Test notification", "This is what a notification looks like.")}>Send a test</button>
      </Group>
    </>
  )
}

function TimeSettings() {
  return (
    <>
      <Choose pref="clock" legend="Clock format" labels={[["system", "System"], ["12", "12 hour"], ["24", "24 hour"]]} />
      <Group legend="Taskbar clock">
        <Toggle pref="seconds" label="Show seconds" />
        <Toggle pref="date" label="Show the date" />
        <Link href="/clock" className="btn" prefetch={false}>Clock and Calendar</Link>
      </Group>
    </>
  )
}

function Keyboard() {
  return (
    <dl className="keys">
      {SHORTCUTS.map(([k, v]) => (
        <div key={k}>
          <dt><kbd>{k}</kbd></dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  )
}

const sizeOf = (keys: string[]) => {
  try {
    return keys.reduce((sum, k) => sum + (localStorage.getItem(k)?.length ?? 0), 0)
  } catch {
    return 0
  }
}

/** What RejectOS keeps, and how to clear each part. */
const KEPT: { name: string; keys: string[]; clear: () => void }[] = [
  { name: "Saved windows", keys: [STORAGE.layout], clear: clearLayout },
  { name: "Icon positions", keys: [STORAGE.icons], clear: resetIcons },
  { name: "Notes", keys: [STORAGE.notes], clear: () => notes.set({}) },
  {
    name: "Pictures",
    keys: [STORAGE.pictures, STORAGE.wallpaperImage],
    clear: () => {
      pictures.set([])
      wallpaperImage.set("")
      setPrefs({ wallpaper: "signal" })
    },
  },
  { name: "Trash", keys: [STORAGE.trash], clear: () => trash.set([]) },
  { name: "Game scores", keys: [STORAGE.scores], clear: () => save(STORAGE.scores, null) },
  { name: "Settings", keys: (Object.keys(OPTIONS) as (keyof Prefs)[]).map(prefKey), clear: resetPrefs },
]

function Storage() {
  const [ask, setAsk] = useState<(typeof KEPT)[number] | "all" | null>(null)
  const [, redraw] = useState(0)
  return (
    <>
      <p className="muted">All of this stays in this browser and goes nowhere else. Clearing cannot be undone.</p>
      <table className="table">
        <thead><tr><th scope="col">Kept</th><th scope="col">Size</th><th scope="col"><span className="sr-only">Action</span></th></tr></thead>
        <tbody>
          {KEPT.map((k) => (
            <tr key={k.name}>
              <th scope="row">{k.name}</th>
              <td>{kilobytes(sizeOf(k.keys))}</td>
              <td><button type="button" className="btn" aria-label={`Clear ${k.name}`} onClick={() => setAsk(k)}>Clear</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="row" style={{ marginTop: 16 }}>
        <button type="button" className="btn btn-primary" onClick={() => setAsk("all")}>Erase everything</button>
      </div>
      {ask && (
        <Confirm
          title={ask === "all" ? "Erase everything RejectOS saved?" : `Clear ${ask.name.toLowerCase()}?`}
          body={ask === "all" ? "Notes, pictures, scores and settings all go, and RejectOS starts fresh." : "This cannot be undone."}
          action={ask === "all" ? "Erase everything" : "Clear"}
          onConfirm={() => {
            if (ask === "all") return eraseEverything()
            ask.clear()
            redraw((n) => n + 1)
            wm.announce(`${ask.name} cleared`)
          }}
          onClose={() => setAsk(null)}
        />
      )}
    </>
  )
}

function About({ version }: { version: string }) {
  return (
    <>
      <dl className="facts">
        <div><dt>System</dt><dd>RejectOS</dd></div>
        <div><dt>Version</dt><dd><VersionUnlock version={version} /></dd></div>
      </dl>
      <ComputerFacts />
      <div className="row" style={{ marginTop: 16 }}>
        <Link href="/system" className="btn" prefetch={false}>About this computer</Link>
        <Link href="/privacy" className="btn" prefetch={false}>Privacy</Link>
        <Link href="/terms" className="btn" prefetch={false}>Terms</Link>
      </div>
    </>
  )
}

const PANELS: Record<Section, (props: { version: string }) => ReactNode> = {
  appearance: Appearance,
  desktop: Desktop,
  power: PowerSettings,
  sound: SoundSettings,
  time: TimeSettings,
  keyboard: Keyboard,
  storage: Storage,
  about: About,
}

export default function Settings({ version = "" }: { version?: string }) {
  const section = useSection()
  const root = useRef<HTMLDivElement>(null)
  useAppFocus(root)
  const Panel = PANELS[section]
  return (
    <div ref={root} className="settings">
      <Tabs label="Settings sections" tabs={SECTIONS} active={section} onChange={showSection} className="tabbed side">
        <h2>{SECTIONS.find(([id]) => id === section)![1]}</h2>
        <Panel version={version} />
      </Tabs>
    </div>
  )
}
