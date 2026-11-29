"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type PointerEvent } from "react"
import { floodFill } from "../flood-fill"
import { drawingName, keepPicture, pictures } from "../pictures"
import { notify } from "../notify"
import { trash } from "../trash"
import { useAppFocus } from "./app-focus"

const W = 640
const H = 440
const UNDO = 20
const TOOLS = [["pencil", "Pencil"], ["eraser", "Eraser"], ["line", "Line"], ["box", "Box"], ["oval", "Oval"], ["fill", "Fill"]] as const
type Tool = (typeof TOOLS)[number][0]
const SHAPES: Tool[] = ["line", "box", "oval"]
const COLOURS: [string, string][] = [
  ["#14110f", "Black"], ["#ffffff", "White"], ["#8a8078", "Grey"], ["#c4342a", "Red"], ["#f28c28", "Orange"], ["#ffd23f", "Yellow"],
  ["#2e8b57", "Green"], ["#2b63c4", "Blue"], ["#7a43c9", "Violet"], ["#ff7ac0", "Pink"], ["#7a4a21", "Brown"], ["#7fd4e8", "Sky"],
]
const SIZES = [2, 4, 8, 16, 32]

type Point = { x: number; y: number }

const downloadLink = (name: string, data: string) => Object.assign(document.createElement("a"), { href: data, download: name }).click()

export default function Paint() {
  const [tool, setTool] = useState<Tool>("pencil")
  const [colour, setColour] = useState(COLOURS[0][0])
  const [size, setSize] = useState(4)
  const [cursor, setCursor] = useState<(Point & { down: boolean; shown: boolean })>({ x: W / 2, y: H / 2, down: false, shown: false })
  const [history, setHistory] = useState({ undo: 0, redo: 0 })
  const [status, setStatus] = useState("Draw with the mouse, a finger or the keyboard.")
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const past = useRef<ImageData[]>([])
  const future = useRef<ImageData[]>([])
  /** The stroke in progress: where it began, was last, and the picture before it. */
  const stroke = useRef<{ start: Point; last: Point; before: ImageData } | null>(null)
  useAppFocus(root)

  const context = () => canvas.current!.getContext("2d", { willReadFrequently: true })!

  useEffect(() => {
    const el = canvas.current!
    // A window brought back from minimised keeps its drawing.
    if (el.dataset.ready) return
    el.dataset.ready = "true"
    const c = el.getContext("2d", { willReadFrequently: true })!
    c.fillStyle = "#ffffff"
    c.fillRect(0, 0, W, H)
  }, [])

  const count = () => setHistory({ undo: past.current.length, redo: future.current.length })

  function remember(before: ImageData) {
    past.current = [...past.current, before].slice(-UNDO)
    future.current = []
    count()
  }

  function line(from: Point, to: Point) {
    const c = context()
    c.strokeStyle = tool === "eraser" ? "#ffffff" : colour
    c.lineWidth = tool === "eraser" ? size * 2 : size
    c.lineCap = "round"
    c.lineJoin = "round"
    c.beginPath()
    c.moveTo(from.x, from.y)
    c.lineTo(to.x, to.y)
    c.stroke()
  }

  function shape(from: Point, to: Point) {
    if (tool === "line") return line(from, to)
    const c = context()
    c.strokeStyle = colour
    c.lineWidth = size
    c.lineJoin = "miter"
    c.beginPath()
    if (tool === "box") c.rect(from.x, from.y, to.x - from.x, to.y - from.y)
    else c.ellipse((from.x + to.x) / 2, (from.y + to.y) / 2, Math.abs(to.x - from.x) / 2, Math.abs(to.y - from.y) / 2, 0, 0, Math.PI * 2)
    c.stroke()
  }

  function begin(at: Point) {
    const c = context()
    const before = c.getImageData(0, 0, W, H)
    if (tool === "fill") {
      const picture = c.getImageData(0, 0, W, H)
      const rgb = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16)) as [number, number, number]
      floodFill(picture.data, W, H, Math.round(Math.min(W - 1, at.x)), Math.round(Math.min(H - 1, at.y)), rgb)
      c.putImageData(picture, 0, 0)
      remember(before)
      return
    }
    stroke.current = { start: at, last: at, before }
    // A tap on its own leaves a dot.
    if (!SHAPES.includes(tool)) line(at, { x: at.x + 0.01, y: at.y })
  }

  function extend(to: Point) {
    const s = stroke.current
    if (!s) return
    if (SHAPES.includes(tool)) {
      context().putImageData(s.before, 0, 0)
      shape(s.start, to)
    } else line(s.last, to)
    s.last = to
  }

  function end(keep = true) {
    const s = stroke.current
    if (!s) return
    stroke.current = null
    if (keep) remember(s.before)
    else context().putImageData(s.before, 0, 0)
  }

  function travel(from: typeof past, to: typeof past) {
    end()
    const next = from.current.at(-1)
    if (!next) return
    from.current = from.current.slice(0, -1)
    to.current = [...to.current, context().getImageData(0, 0, W, H)]
    context().putImageData(next, 0, 0)
    count()
  }

  const point = (e: PointerEvent): Point => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }

  function keys(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase()
      if (key === "z" && !e.shiftKey) travel(past, future)
      else if (key === "y" || key === "z") travel(future, past)
      else return
      return e.preventDefault()
    }
    if (e.altKey) return
    const step = e.shiftKey ? 32 : 8
    const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (move[e.key]) {
      const next = { x: Math.max(0, Math.min(W, cursor.x + move[e.key][0])), y: Math.max(0, Math.min(H, cursor.y + move[e.key][1])) }
      if (cursor.down) extend(next)
      setCursor({ ...cursor, ...next, shown: true })
    } else if (e.key === " " || e.key === "Enter") {
      if (cursor.down) {
        end()
        setCursor({ ...cursor, down: false, shown: true })
        setStatus("Pen up.")
      } else {
        begin(cursor)
        const down = tool !== "fill"
        setCursor({ ...cursor, down, shown: true })
        setStatus(down ? "Pen down. Arrows draw, Space lifts the pen." : "Filled.")
      }
    } else if (e.key === "Escape" && cursor.down) {
      end(false)
      setCursor({ ...cursor, down: false })
      setStatus("Cancelled.")
    } else return
    e.preventDefault()
    e.stopPropagation()
  }

  function save() {
    // Names in the Trash count too, so a restored drawing keeps a name of its own.
    const name = drawingName([...pictures.get(), ...trash.get()])
    const problem = keepPicture(name, canvas.current!.toDataURL("image/png"))
    setStatus(problem ?? `Saved to Pictures as ${name}.`)
    if (!problem) notify("Picture saved", `${name} is in Pictures.`, "/pictures")
  }

  return (
    <div ref={root} className="paint">
      <div className="tool-bar" role="toolbar" aria-label="Paint tools">
        <div className="tool-group" role="group" aria-label="Tool">
          {TOOLS.map(([id, label]) => (
            <button key={id} type="button" className="btn" aria-pressed={tool === id} onClick={() => { end(); setCursor((c) => ({ ...c, down: false })); setTool(id) }}>
              {label}
            </button>
          ))}
        </div>
        <label className="tool-group">
          <span className="sr-only">Brush size</span>
          <select className="select" value={size} onChange={(e) => setSize(Number(e.target.value))}>
            {SIZES.map((s) => <option key={s} value={s}>{s} px</option>)}
          </select>
        </label>
        <div className="tool-group" role="group" aria-label="Colour">
          {COLOURS.map(([value, label]) => (
            <button key={value} type="button" className="swatch" style={{ background: value }} aria-label={label} title={label} aria-pressed={colour === value} onClick={() => setColour(value)} />
          ))}
          <input type="color" aria-label="Any other colour" value={colour} onChange={(e) => setColour(e.target.value)} />
        </div>
        <div className="tool-group">
          <button type="button" className="btn" aria-disabled={!history.undo} onClick={() => travel(past, future)}>Undo</button>
          <button type="button" className="btn" aria-disabled={!history.redo} onClick={() => travel(future, past)}>Redo</button>
          <button type="button" className="btn" onClick={() => { remember(context().getImageData(0, 0, W, H)); context().fillStyle = "#ffffff"; context().fillRect(0, 0, W, H) }}>Clear</button>
          <button type="button" className="btn btn-primary" onClick={save}>Save</button>
          <button type="button" className="btn" onClick={() => downloadLink("drawing.png", canvas.current!.toDataURL("image/png"))}>Download</button>
          <Link href="/pictures" className="btn" prefetch={false}>Pictures</Link>
        </div>
      </div>
      <div className="paint-field">
        <div className="paint-sheet">
          <canvas
            ref={canvas}
            width={W}
            height={H}
            tabIndex={0}
            data-play
            role="img"
            aria-label="Drawing sheet. Arrow keys move the pen, Shift moves further, Space puts it down and lifts it, Control Z undoes."
            onKeyDown={keys}
            onBlur={() => { end(); setCursor((c) => ({ ...c, down: false, shown: false })) }}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              setCursor((c) => ({ ...c, down: false, shown: false }))
              begin(point(e))
            }}
            onPointerMove={(e) => e.buttons && extend(point(e))}
            onPointerUp={() => end()}
            onPointerCancel={() => end()}
          />
          {cursor.shown && <span className="paint-cursor" data-down={cursor.down || undefined} style={{ left: `${(cursor.x / W) * 100}%`, top: `${(cursor.y / H) * 100}%` }} aria-hidden="true" />}
        </div>
      </div>
      <p className="pane-note" role="status">{status}</p>
    </div>
  )
}
