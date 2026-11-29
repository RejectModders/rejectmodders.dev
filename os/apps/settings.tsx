"use client"

import { resetPrefs, setPrefs, usePrefs, type Prefs } from "../prefs"
import { resetIcons } from "../shell/icon-positions"
import { clearLayout, wm } from "../wm/store"

type Choice<K extends keyof Prefs> = { key: K; legend: string; hint: string; options: [Prefs[K], string][] }

const choices = [
  { key: "theme", legend: "Theme", hint: "System follows your device's light or dark setting.", options: [["system", "System"], ["light", "Light"], ["dark", "Dark"]] },
  { key: "motion", legend: "Motion", hint: "Reduce stops the wallpaper and every animation. Your device's reduced motion setting always wins.", options: [["system", "System"], ["reduce", "Reduce"]] },
  { key: "wallpaper", legend: "Wallpaper", hint: "Signal draws circuit traces behind the desktop. Plain is a quiet dot grid.", options: [["signal", "Signal"], ["plain", "Plain"]] },
  { key: "boot", legend: "Boot screen", hint: "When the home page shows the startup screen. Any key or click skips it.", options: [["always", "Every visit"], ["session", "Once per session"], ["off", "Off"]] },
] as const satisfies readonly Choice<"theme" | "motion" | "wallpaper" | "boot">[]

export function Settings() {
  const prefs = usePrefs()
  return (
    <form onSubmit={(e) => e.preventDefault()}>
      {choices.map((c) => (
        <fieldset key={c.key} className="field">
          <legend>{c.legend}</legend>
          <p className="hint">{c.hint}</p>
          <div className="options">
            {c.options.map(([value, label]) => (
              <label key={value}>
                <input
                  type="radio"
                  name={c.key}
                  value={value}
                  checked={prefs[c.key] === value}
                  onChange={() => setPrefs({ [c.key]: value })}
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <fieldset className="field">
        <legend>Restart</legend>
        <p className="hint">Power, Restart and the reboot command can play the full boot log, or restart straight away.</p>
        <div className="options">
          <label>
            <input type="checkbox" checked={prefs.bootLog} onChange={(e) => setPrefs({ bootLog: e.target.checked })} />
            Show the boot log on restart
          </label>
        </div>
      </fieldset>
      <fieldset className="field">
        <legend>Saved state</legend>
        <p className="hint">RejectOS remembers your windows and desktop icons. It is stored only in this browser.</p>
        <div className="row">
          <button type="button" className="btn" onClick={() => { clearLayout(); wm.announce("Saved windows forgotten") }}>Forget saved windows</button>
          <button type="button" className="btn" onClick={() => { resetIcons(); wm.announce("Icons put back") }}>Reset icon positions</button>
          <button type="button" className="btn" onClick={() => { resetPrefs(); wm.announce("Settings reset") }}>Reset settings</button>
          <button type="button" className="btn btn-primary" onClick={() => wm.setRebooting(true)}>Restart now</button>
        </div>
      </fieldset>
    </form>
  )
}
