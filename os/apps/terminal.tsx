"use client"

import { useRef, useState } from "react"
import { setPrefs, type ThemePref } from "../prefs"
import { wm } from "../wm/store"
import { prompt, run, type Node } from "./terminal-commands"

interface Entry {
  id: number
  cmd?: string
  cwd: string
  lines: string[]
}

export function Terminal({ help, root, version }: { help: string[]; root: Node; version: string }) {
  const [cwd, setCwd] = useState("/home/liam")
  const [log, setLog] = useState<Entry[]>([{ id: 0, cmd: "help", cwd: "/home/liam", lines: help }])
  const [value, setValue] = useState("")
  const history = useRef<string[]>([])
  const cursor = useRef(0)
  const input = useRef<HTMLInputElement>(null)

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const cmd = value
    setValue("")
    if (cmd.trim()) history.current.push(cmd)
    cursor.current = history.current.length
    const res = run(cmd, cwd, root, version, history.current)
    if (res.action?.kind === "clear") {
      setLog([])
      return
    }
    setLog((l) => [...l, { id: l.length + 1, cmd, cwd, lines: res.lines }])
    if (res.cwd) setCwd(res.cwd)
    if (res.action?.kind === "open") wm.go(res.action.href)
    if (res.action?.kind === "theme") setPrefs({ theme: res.action.value as ThemePref })
    if (res.action?.kind === "reboot") wm.setRebooting(true)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    const h = history.current
    if (e.key === "ArrowUp" && cursor.current > 0) {
      cursor.current -= 1
      setValue(h[cursor.current])
    } else if (e.key === "ArrowDown") {
      cursor.current = Math.min(h.length, cursor.current + 1)
      setValue(h[cursor.current] ?? "")
    } else return
    e.preventDefault()
  }

  return (
    <div className="term" onClick={() => input.current?.focus()}>
      <ol role="log" aria-label="Terminal output" style={{ listStyle: "none" }}>
        {log.map((entry) => (
          <li key={entry.id}>
            {entry.cmd !== undefined && (
              <div><span className="p">{prompt(entry.cwd)}</span> {entry.cmd}</div>
            )}
            {entry.lines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </li>
        ))}
      </ol>
      <form onSubmit={submit} className="term-line">
        <label htmlFor="term-input" className="p">{prompt(cwd)}</label>
        <input
          ref={input}
          id="term-input"
          className="term-input"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
        />
      </form>
      <div className="term-chips" aria-label="Common commands">
        {["help", "ls", "whoami", "fetch", "open about.md"].map((c) => (
          <button key={c} type="button" className="chip" onClick={() => { setValue(c); input.current?.focus() }}>{c}</button>
        ))}
      </div>
    </div>
  )
}
