"use client"

// The full screen programs: a pager, an editor and a window monitor.
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { pretty } from "../../term/fs"
import { duration, stateName } from "../../term/system"
import type { Host, Line, Process, Program } from "../../term/types"
import { Row } from "./output"

interface ProgramProps {
  host: Host
  /** Writes a file. Returns an error message, or null. */
  save(path: string, text: string): string | null
  quit(): void
}

function Pager({ program, quit }: ProgramProps & { program: Extract<Program, { type: "less" }> }) {
  const body = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const found = useRef(-1)

  useEffect(() => body.current?.focus(), [])
  useEffect(() => {
    if (searching) field.current?.focus()
  }, [searching])

  const move = (amount: number) => body.current?.scrollBy({ top: amount })

  function next(from: number) {
    const text = (l: Line) => l.map((s) => s.t).join("").toLowerCase()
    const hit = program.lines.findIndex((l, i) => i > from && text(l).includes(query.toLowerCase()))
    found.current = hit
    setStatus(hit < 0 ? "Pattern not found" : "")
    if (hit >= 0) body.current?.children[hit]?.scrollIntoView({ block: "start" })
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const el = body.current!
    const line = 20
    const page = el.clientHeight - line
    const keys: Record<string, () => void> = {
      q: quit,
      Escape: quit,
      j: () => move(line),
      ArrowDown: () => move(line),
      k: () => move(-line),
      ArrowUp: () => move(-line),
      " ": () => move(page),
      f: () => move(page),
      PageDown: () => move(page),
      b: () => move(-page),
      PageUp: () => move(-page),
      g: () => el.scrollTo({ top: 0 }),
      Home: () => el.scrollTo({ top: 0 }),
      G: () => el.scrollTo({ top: el.scrollHeight }),
      End: () => el.scrollTo({ top: el.scrollHeight }),
      "/": () => setSearching(true),
      n: () => query && next(found.current),
    }
    const action = keys[e.key]
    if (!action) return
    e.preventDefault()
    action()
  }

  return (
    <div className="tty-program">
      <div ref={body} className="tty-body" tabIndex={0} data-autofocus role="document" aria-label={`Pager: ${program.title}`} onKeyDown={onKeyDown}>
        {program.lines.map((line, i) => (
          <Row key={i} line={line} />
        ))}
        <div className="t-line c-dim">(END)</div>
      </div>
      <div className="tty-bar">
        {searching ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setSearching(false)
              next(-1)
              body.current?.focus()
            }}
          >
            <label>
              /
              <input ref={field} value={query} onChange={(e) => setQuery(e.target.value)} spellCheck={false} aria-label="Search for" />
            </label>
          </form>
        ) : (
          <span role="status">{status || program.title}</span>
        )}
        <span className="tty-keys-bar">
          <button type="button" onClick={() => setSearching(true)}>/ Search</button>
          <button type="button" onClick={quit}>q Quit</button>
        </span>
      </div>
    </div>
  )
}

function Editor({ program, save, quit }: ProgramProps & { program: Extract<Program, { type: "nano" }> }) {
  const area = useRef<HTMLTextAreaElement>(null)
  const [text, setText] = useState(program.text)
  const [saved, setSaved] = useState(program.text)
  const [message, setMessage] = useState(program.readonly ? "[ File is read only ]" : "")
  const [asking, setAsking] = useState(false)
  const yes = useRef<HTMLButtonElement>(null)
  const modified = text !== saved

  useEffect(() => area.current?.focus(), [])
  useEffect(() => {
    if (asking) yes.current?.focus()
  }, [asking])

  function write() {
    const body = text === "" || text.endsWith("\n") ? text : `${text}\n`
    const error = save(program.path, body)
    if (error) {
      setMessage(`[ Error writing ${pretty(program.path)}: ${error} ]`)
      return false
    }
    setSaved(text)
    const count = body.split("\n").length - 1
    setMessage(`[ Wrote ${count} ${count === 1 ? "line" : "lines"} ]`)
    return true
  }

  const leave = () => (modified ? setAsking(true) : quit())
  const stay = () => {
    setAsking(false)
    area.current?.focus()
  }

  function onKeyDown(e: KeyboardEvent) {
    if (asking) {
      const k = e.key.toLowerCase()
      if (k === "y") { if (write()) quit(); else stay() }
      else if (k === "n") quit()
      else if (k === "c" || e.key === "Escape") stay()
      else return
    } else {
      if (!e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === "o" || k === "s") write()
      else if (k === "x") {
        // Ctrl+X still cuts a selection, as it would in any text box.
        const el = area.current!
        if (el.selectionStart !== el.selectionEnd) return
        leave()
      } else return
    }
    e.preventDefault()
  }

  return (
    <div className="tty-program" onKeyDown={onKeyDown}>
      <div className="tty-bar">
        <span>rmnano 2.0</span>
        <span>{pretty(program.path)}</span>
        <span>{modified ? "Modified" : ""}</span>
      </div>
      <textarea
        ref={area}
        data-autofocus
        className="tty-body tty-edit"
        aria-label={`Editing ${pretty(program.path)}`}
        value={text}
        spellCheck={false}
        autoCapitalize="off"
        onChange={(e) => {
          setText(e.target.value)
          setMessage("")
        }}
      />
      <div className="tty-status" role="status">{asking ? "Save modified buffer?" : message}</div>
      <div className="tty-bar">
        <span className="tty-keys-bar">
          {asking ? (
            <>
              <button ref={yes} type="button" onClick={() => (write() ? quit() : stay())}>Y Yes</button>
              <button type="button" onClick={quit}>N No</button>
              <button type="button" onClick={stay}>C Cancel</button>
            </>
          ) : (
            <>
              <button type="button" onClick={write}>^O Write Out</button>
              <button type="button" onClick={leave}>^X Exit</button>
            </>
          )}
        </span>
      </div>
    </div>
  )
}

function Monitor({ host, quit }: ProgramProps) {
  const body = useRef<HTMLDivElement>(null)
  const [list, setList] = useState<Process[]>(() => host.processes())
  const [pid, setPid] = useState(() => host.processes()[0]?.pid)
  const [elements, setElements] = useState(0)
  const at = Math.max(0, list.findIndex((p) => p.pid === pid))
  const current = list[at]

  useEffect(() => {
    body.current?.focus()
    const refresh = () => {
      setList(host.processes())
      setElements(document.getElementsByTagName("*").length)
    }
    refresh()
    const id = setInterval(refresh, 1000)
    return () => clearInterval(id)
  }, [host])

  function end() {
    if (current) host.kill(current.pid)
    setList(host.processes())
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.key === "q" || e.key === "Escape") quit()
    else if (e.key === "ArrowDown") setPid(list[Math.min(list.length - 1, at + 1)]?.pid)
    else if (e.key === "ArrowUp") setPid(list[Math.max(0, at - 1)]?.pid)
    else if (e.key === "k") end()
    else if (e.key === "Enter" && e.target === body.current && current) host.open(current.href)
    else return
    e.preventDefault()
  }

  return (
    <div className="tty-program" onKeyDown={onKeyDown}>
      <div ref={body} className="tty-body" tabIndex={0} data-autofocus aria-label="Window monitor">
        <div className="t-line">top - up {duration(host.uptime())}, 1 user</div>
        <div className="t-line">
          Windows: {list.length} total, {list.filter((p) => p.state === "min").length} minimised. Page elements: {elements}
        </div>
        <table className="tty-table">
          <thead>
            <tr><th scope="col">PID</th><th scope="col">STATE</th><th scope="col">TIME</th><th scope="col">NODES</th><th scope="col">COMMAND</th></tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.pid} aria-selected={p === current} onClick={() => setPid(p.pid)}>
                <td>{p.pid}</td>
                <td>{stateName[p.state]}</td>
                <td>{duration(p.seconds)}</td>
                <td>{p.nodes}</td>
                <td><button type="button" onClick={() => setPid(p.pid)}>{p.name}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="tty-bar">
        <span>{current ? `Selected: ${current.name}` : "No windows"}</span>
        <span className="tty-keys-bar">
          <button type="button" onClick={() => current && host.open(current.href)}>Enter Show</button>
          <button type="button" onClick={end}>k Close</button>
          <button type="button" onClick={quit}>q Quit</button>
        </span>
      </div>
    </div>
  )
}

export function FullScreen({ program, ...rest }: ProgramProps & { program: Program }) {
  if (program.type === "less") return <Pager program={program} {...rest} />
  if (program.type === "nano") return <Editor program={program} {...rest} />
  return <Monitor {...rest} />
}
