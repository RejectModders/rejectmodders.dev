"use client"

// One terminal tab: the scrollback, the prompt line typed into it, history
// search, completion and whichever full screen program is running.
import { useEffect, useId, useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react"
import { setPrefs } from "../../prefs"
import { lookup, write, type FsNode } from "../../term/fs"
import { Shell } from "../../term/shell"
import type { Host, Line, Program } from "../../term/types"
import { getState, wm } from "../../wm/store"
import { Row } from "./output"
import { FullScreen } from "./programs"

const SCROLLBACK = 1000

let keys = 0
const number = (lines: Line[]) => lines.map((line) => ({ key: keys++, line }))

export interface Look {
  size: number
  scheme: string
}

interface Props {
  root: FsNode
  version: string
  active: boolean
  look: Look
  onLook(change: Partial<Look>): Look
  onTitle(title: string): void
  onExit(): void
  /** Called after anything that may have changed files. */
  onFiles(): void
}

const keyRow = ["Tab", "Ctrl", "Esc", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"] as const
const keyNames: Record<string, [string, string]> = {
  ArrowUp: ["↑", "Up"],
  ArrowDown: ["↓", "Down"],
  ArrowLeft: ["←", "Left"],
  ArrowRight: ["→", "Right"],
}

export function Session(props: Props) {
  const { active, onExit } = props
  const id = useId()
  const screen = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const caretNext = useRef<number | null>(null)
  const history = useRef({ at: 0, draft: "" })
  const lastTab = useRef(false)

  const [program, setProgram] = useState<Program | null>(null)
  const [value, setValue] = useState("")
  const [search, setSearch] = useState<{ query: string; at: number } | null>(null)
  const [ctrl, setCtrl] = useState(false)
  const [exited, setExited] = useState(false)
  const [log, setLog] = useState(() => {
    const motd = lookup(props.root, "/etc/motd").node?.text ?? ""
    return number(motd.replace(/\n$/, "").split("\n").map((t) => [{ t }]))
  })

  // What the shell asks of the terminal around it. Everything here is stable
  // for the life of the tab.
  const [shell] = useState(() => {
    const host: Host = {
      open: (href) => wm.go(href),
      openUrl: (url) => void window.open(url, "_blank", "noopener,noreferrer"),
      processes: () => {
        const { wins, stack } = getState()
        return wins.map((w) => ({
          pid: w.pid,
          name: w.name,
          href: w.href,
          state: w.min ? "min" : w.href === stack.at(-1) ? "front" : "open",
          seconds: (Date.now() - w.since) / 1000,
          nodes: document.querySelector(`[data-win="${CSS.escape(w.href)}"]`)?.getElementsByTagName("*").length ?? 0,
        }))
      },
      kill: (pid) => {
        const found = getState().wins.find((w) => w.pid === pid)
        if (found) wm.close(found.href)
        return Boolean(found)
      },
      theme: (theme) => setPrefs({ theme }),
      look: props.onLook,
      program: setProgram,
      reboot: () => wm.setRebooting(true),
      clear: () => setLog([]),
      exit: () => setExited(true),
      columns: () => {
        const area = document.getElementById(`${id}-screen`)
        const char = (area?.querySelector(".tty-ruler")?.getBoundingClientRect().width ?? 80) / 10
        return Math.max(20, Math.floor(((area?.clientWidth || 640) - 20) / (char || 8)))
      },
      viewport: () => `${window.innerWidth}x${window.innerHeight}`,
      uptime: () => performance.now() / 1000,
    }
    return new Shell(props.root, host, props.version)
  })

  const [prompt, setPrompt] = useState<Line>(() => shell.prompt())
  const length = prompt.reduce((n, s) => n + s.t.length, 0)

  useEffect(() => {
    if (exited) onExit()
  }, [exited, onExit])

  const print = (lines: Line[]) => {
    const added = number(lines)
    setLog((old) => [...old, ...added].slice(-SCROLLBACK))
  }

  function run(line: string) {
    setValue("")
    setSearch(null)
    // The typed line goes in first, so that clear wipes it along with the rest.
    print([[...shell.prompt(), { t: line }]])
    print(shell.run(line))
    history.current = { at: shell.session.history.length, draft: "" }
    setPrompt(shell.prompt())
    props.onTitle(shell.prompt().slice(0, -1).map((s) => s.t).join(""))
    props.onFiles()
  }

  function put(text: string, caret = text.length) {
    caretNext.current = caret
    setValue(text)
  }

  useLayoutEffect(() => {
    const el = input.current
    if (!el) return
    el.style.height = "auto"
    el.style.height = `${el.scrollHeight}px`
    if (caretNext.current !== null) {
      el.setSelectionRange(caretNext.current, caretNext.current)
      caretNext.current = null
    }
  }, [value, prompt, program, search, props.look.size, active])

  // New output and typing keep the prompt in view.
  useLayoutEffect(() => {
    const el = screen.current
    if (el) el.scrollTop = el.scrollHeight
  }, [log, value, search, program, active])

  // A terminal that has just appeared in front is ready to be typed into.
  useEffect(() => {
    const front = input.current?.closest("[data-win]")?.getAttribute("data-win") === getState().stack.at(-1)
    if (front && input.current?.hasAttribute("data-autofocus")) input.current.focus({ preventScroll: true })
  }, [])

  // Take the focus back when a program ends or this tab comes forward.
  const wasBusy = useRef(false)
  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !program && (wasBusy.current || !wasActive.current)) input.current?.focus({ preventScroll: true })
    wasBusy.current = Boolean(program)
    wasActive.current = active
  }, [program, active])

  const matchFrom = (query: string, before: number) => {
    const h = shell.session.history
    for (let i = Math.min(before, h.length) - 1; i >= 0; i--) if (h[i].includes(query)) return i
    return -1
  }
  const match = search ? (shell.session.history[search.at] ?? "") : ""

  function recall(step: -1 | 1) {
    const h = shell.session.history
    const at = Math.max(0, Math.min(h.length, history.current.at + step))
    if (at === history.current.at) return
    if (history.current.at >= h.length) history.current.draft = value
    history.current.at = at
    put(h[at] ?? history.current.draft)
  }

  function complete() {
    const el = input.current!
    const result = shell.complete(value, el.selectionStart)
    put(result.text, result.caret)
    if (result.options.length && lastTab.current) {
      const width = Math.max(...result.options.map((o) => o.length)) + 2
      const per = Math.max(1, Math.floor(shell.session.host.columns() / width))
      const rows: Line[] = [[...shell.prompt(), { t: value }]]
      for (let i = 0; i < result.options.length; i += per) rows.push([{ t: result.options.slice(i, i + per).map((o) => o.padEnd(width)).join("") }])
      print(rows)
    }
    lastTab.current = true
  }

  /** Handles one key, from a keyboard or the phone key row. True when used. */
  function press(key: string, withCtrl: boolean): boolean {
    const el = input.current!
    if (key !== "Tab") lastTab.current = false
    const letter = key.toLowerCase()
    if (search) {
      if (withCtrl && letter === "r") {
        const older = matchFrom(search.query, search.at)
        if (older >= 0) setSearch({ ...search, at: older })
      } else if (key === "Enter") run(match || search.query)
      else if ((withCtrl && (letter === "c" || letter === "g"))) setSearch(null)
      else if (key === "Escape" || key === "Tab" || key.startsWith("Arrow")) {
        setSearch(null)
        if (match) put(match)
      } else return false
      return true
    }
    if (withCtrl) {
      if (letter === "r") setSearch({ query: "", at: shell.session.history.length })
      else if (letter === "c") {
        if (el.selectionStart !== el.selectionEnd || window.getSelection()?.toString()) return false
        print([[...shell.prompt(), { t: `${value}^C` }]])
        history.current = { at: shell.session.history.length, draft: "" }
        setValue("")
      } else if (letter === "l") setLog([])
      else if (letter === "d") { if (value) return false; props.onExit() }
      else if (letter === "u") put(value.slice(el.selectionStart), 0)
      else if (letter === "a") el.setSelectionRange(0, 0)
      else if (letter === "e") el.setSelectionRange(value.length, value.length)
      else return false
      return true
    }
    if (key === "Enter") run(value)
    else if (key === "Tab") {
      // On an empty line Tab moves on, so the keyboard is never trapped here.
      if (!value) return false
      complete()
    } else if (key === "ArrowUp") recall(-1)
    else if (key === "ArrowDown") recall(1)
    else if (key === "Escape") setValue("")
    else return false
    return true
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.altKey || e.metaKey || e.nativeEvent.isComposing || (e.key === "Tab" && e.shiftKey) || (e.ctrlKey && e.shiftKey)) return
    if (e.key === "Control" || e.key === "Shift") return
    if (press(e.key, e.ctrlKey || ctrl)) e.preventDefault()
    if (ctrl) setCtrl(false)
  }

  function onChange(next: string) {
    lastTab.current = false
    // Phone keyboards report letters only here, so the Ctrl button is applied here too.
    if (ctrl && next.length > value.length) {
      const typed = next[(input.current?.selectionStart ?? next.length) - 1]
      setCtrl(false)
      if (typed && press(typed, true)) return
    }
    if (search) {
      const query = next.replace(/\n/g, "")
      const at = matchFrom(query, shell.session.history.length)
      setSearch({ query, at: query && at >= 0 ? at : shell.session.history.length })
    } else setValue(next)
  }

  // Pasting several lines runs the finished ones, as a terminal does.
  function onPaste(e: ClipboardEvent<HTMLTextAreaElement>) {
    const text = e.clipboardData.getData("text").replace(/\r\n?/g, "\n")
    if (search || !text.includes("\n")) return
    e.preventDefault()
    const el = e.currentTarget
    const all = (value.slice(0, el.selectionStart) + text).split("\n")
    const rest = (all.pop() ?? "") + value.slice(el.selectionEnd)
    all.slice(0, 50).forEach(run)
    put(rest)
  }

  function tap(key: (typeof keyRow)[number]) {
    const el = input.current!
    if (key === "Ctrl") return setCtrl((c) => !c)
    el.focus({ preventScroll: true })
    if (key === "ArrowLeft" || key === "ArrowRight") {
      const to = Math.max(0, el.selectionStart + (key === "ArrowLeft" ? -1 : 1))
      el.setSelectionRange(to, to)
    } else press(key === "Esc" ? "Escape" : key, ctrl)
    setCtrl(false)
  }

  return (
    <div className="tty-session" hidden={!active}>
      <div
        ref={screen}
        id={`${id}-screen`}
        className="tty-screen"
        hidden={Boolean(program)}
        onClick={(e) => {
          // A click puts the cursor on the prompt, unless text is being selected.
          if (!(e.target as Element).closest("a, textarea") && !window.getSelection()?.toString()) input.current?.focus({ preventScroll: true })
        }}
      >
        <span className="tty-ruler" aria-hidden="true">0000000000</span>
        <div role="log" aria-label="Terminal output">
          {log.map((l) => (
            <Row key={l.key} line={l.line} />
          ))}
        </div>
        <div className="t-input" data-search={search ? true : undefined}>
          {search ? (
            <div className="t-line" aria-live="polite">
              (reverse-i-search)`{search.query}<span className="t-caret" aria-hidden="true" />&apos;: {match}
            </div>
          ) : (
            <label htmlFor={id} className="t-prompt">
              <Row line={prompt} />
            </label>
          )}
          <textarea
            ref={input}
            id={id}
            data-autofocus={active && !program ? true : undefined}
            rows={1}
            value={search ? search.query : value}
            style={search ? undefined : { textIndent: `${length}ch` }}
            aria-label={search ? "Search command history" : undefined}
            aria-describedby={`${id}-help`}
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            autoComplete="off"
            enterKeyHint="send"
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
          />
          <span id={`${id}-help`} className="sr-only">Tab completes. Shift and Tab leaves the terminal.</span>
        </div>
      </div>
      {program && (
        <FullScreen
          program={program}
          host={shell.session.host}
          save={(path, text) => {
            const error = write(shell.session.root, path, text)
            if (!error) props.onFiles()
            return error
          }}
          quit={() => setProgram(null)}
        />
      )}
      <div className="tty-keyrow" role="toolbar" aria-label="Terminal keys" hidden={Boolean(program)}>
        {keyRow.map((k) => (
          <button
            key={k}
            type="button"
            aria-label={keyNames[k]?.[1]}
            aria-pressed={k === "Ctrl" ? ctrl : undefined}
            // Keeps the on screen keyboard open.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => tap(k)}
          >
            {keyNames[k]?.[0] ?? k}
          </button>
        ))}
      </div>
    </div>
  )
}
