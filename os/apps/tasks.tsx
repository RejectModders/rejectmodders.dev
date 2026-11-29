"use client"

import { useEffect, useRef, useState } from "react"
import { kilobytes, kill, processes, storedBytes } from "../processes"
import { duration, stateName } from "../term/system"
import { wm } from "../wm/store"
import { useAppFocus } from "./app-focus"

function sample() {
  return { list: processes(), stored: storedBytes(), up: performance.now() / 1000 }
}

export default function TaskManager() {
  const [now, setNow] = useState(sample)
  const [chosen, setChosen] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  useAppFocus(root)

  useEffect(() => {
    // The first reading is taken before this window has finished drawing.
    const first = requestAnimationFrame(() => setNow(sample()))
    const every = setInterval(() => setNow(sample()), 1000)
    return () => {
      cancelAnimationFrame(first)
      clearInterval(every)
    }
  }, [])

  const selected = now.list.find((p) => p.pid === chosen) ?? null
  const act = (run: () => void) => {
    run()
    setNow(sample())
  }
  const most = Math.max(1, ...now.list.map((p) => p.nodes))

  return (
    <div ref={root} className="tasks">
      <dl className="facts">
        <div><dt>Windows</dt><dd>{now.list.length}</dd></div>
        <div><dt>Elements</dt><dd>{now.list.reduce((n, p) => n + p.nodes, 0)}</dd></div>
        <div><dt>Saved here</dt><dd>{kilobytes(now.stored)}</dd></div>
        <div><dt>Up</dt><dd>{duration(now.up)}</dd></div>
      </dl>
      <div className="row tasks-actions" role="toolbar" aria-label="Task actions">
        <button type="button" className="btn" disabled={!selected} onClick={() => selected && wm.focus(selected.href)}>Switch to</button>
        <button type="button" className="btn" disabled={!selected || selected.state === "min"} onClick={() => selected && act(() => wm.minimise(selected.href))}>Minimise</button>
        <button type="button" className="btn btn-primary" disabled={!selected} onClick={() => selected && act(() => kill(selected.pid))}>End task</button>
      </div>
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Open windows. Choose one, then use the buttons above.</caption>
          <thead>
            <tr><th scope="col">Name</th><th scope="col">PID</th><th scope="col">State</th><th scope="col">Open for</th><th scope="col">Elements</th></tr>
          </thead>
          <tbody>
            {now.list.map((p, i) => (
              <tr key={p.pid} data-selected={p.pid === chosen || undefined} onClick={() => setChosen(p.pid)} onDoubleClick={() => wm.focus(p.href)}>
                <th scope="row">
                  <button type="button" className="row-pick" aria-pressed={p.pid === chosen} data-play={i === 0 || undefined} onClick={() => setChosen(p.pid)}>
                    {p.name}
                  </button>
                </th>
                <td>{p.pid}</td>
                <td>{stateName[p.state]}</td>
                <td>{duration(p.seconds)}</td>
                <td>
                  {p.nodes}
                  <span className="meter" aria-hidden="true" style={{ width: `${(p.nodes / most) * 100}%` }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">These are the windows of RejectOS and the elements each one draws. Nothing here reads your computer.</p>
    </div>
  )
}
