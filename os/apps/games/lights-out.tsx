"use client"

import { plural } from "@/lib/plural"
import { useRef, useState, type CSSProperties } from "react"
import { dark, LIGHTS, newLights, press } from "../../games/lights"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { GameBar, Status, useBest, useRovingGrid } from "./kit"

export default function LightsOut() {
  const [level, setLevel] = useState(1)
  const [start, setStart] = useState(() => newLights(1))
  const [lamps, setLamps] = useState(start)
  const [moves, setMoves] = useState(0)
  const [best, offer] = useBest("lights-out")
  const root = useRef<HTMLDivElement>(null)
  const cell = useRovingGrid(LIGHTS, LIGHTS * LIGHTS)
  useAppFocus(root)
  const done = dark(lamps)

  function begin(next: number) {
    const fresh = newLights(next)
    setLevel(next)
    setStart(fresh)
    setLamps(fresh)
    setMoves(0)
  }

  function hit(at: number) {
    if (done) return
    const next = press(lamps, at)
    setLamps(next)
    setMoves(moves + 1)
    if (dark(next)) {
      play("win")
      offer(level)
    } else play("move")
  }

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Level", level], ["Moves", moves], ["Best level", best ?? "none"]]}>
        <button type="button" className="btn" onClick={() => { setLamps(start); setMoves(0) }}>Restart level</button>
        {done ? (
          <button type="button" className="btn btn-primary" onClick={() => begin(level + 1)}>Next level</button>
        ) : (
          <button type="button" className="btn" onClick={() => begin(level)}>New board</button>
        )}
      </GameBar>
      <Status>{done ? `All dark in ${plural(moves, "move")}.` : `Turn every lamp off. ${lamps.filter(Boolean).length} still lit.`}</Status>
      <div className="g-field">
        <div className="g-grid lights" role="group" aria-label="Lamps" data-state={done ? "won" : "playing"} style={{ "--cols": LIGHTS, "--rows": LIGHTS } as CSSProperties}>
          {lamps.map((on, i) => (
            <button
              key={i}
              {...cell(i)}
              type="button"
              className="g-cell"
              aria-pressed={on}
              aria-label={`Lamp row ${Math.floor(i / LIGHTS) + 1}, column ${(i % LIGHTS) + 1}`}
              onClick={() => hit(i)}
            >
              <span className="g-lamp" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
