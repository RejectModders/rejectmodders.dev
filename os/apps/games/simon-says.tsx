"use client"

import { plural } from "@/lib/plural"
import { useEffect, useRef, useState } from "react"
import { idle, listen, nextRound, press, roundDone, rounds, type Simon } from "../../games/simon"
import { useAppFocus } from "../app-focus"
import { play, tone } from "../../sound"
import { GameBar, Status, useBest } from "./kit"

// Each pad has a number, a shape and a note, so no one sense is needed.
const PADS = [
  { shape: "triangle", note: 262 },
  { shape: "square", note: 330 },
  { shape: "circle", note: 392 },
  { shape: "diamond", note: 523 },
]

export default function SimonSays() {
  const [game, setGame] = useState<Simon>(idle)
  const [lit, setLit] = useState<number | null>(null)
  const [best, offer] = useBest("simon-says")
  const root = useRef<HTMLDivElement>(null)
  const dim = useRef(0)
  useAppFocus(root)

  // The machine's turn: light each step, then hand over.
  useEffect(() => {
    if (game.state !== "watch") return
    const beat = Math.max(320, 620 - game.sequence.length * 25)
    const timers = game.sequence.flatMap((pad, i) => [
      window.setTimeout(() => {
        setLit(pad)
        tone(PADS[pad].note, beat / 1000 - 0.1)
      }, 600 + i * beat),
      window.setTimeout(() => setLit(null), 600 + i * beat + beat * 0.7),
    ])
    timers.push(window.setTimeout(() => setGame(listen), 600 + game.sequence.length * beat))
    return () => timers.forEach(clearTimeout)
  }, [game])

  // A finished round earns the next one after a breath.
  useEffect(() => {
    if (!roundDone(game)) return
    const id = setTimeout(() => setGame(nextRound), 800)
    return () => clearTimeout(id)
  }, [game])

  useEffect(() => () => clearTimeout(dim.current), [])

  function hit(pad: number) {
    const next = press(game, pad)
    if (next === game) return
    setGame(next)
    if (next.state === "over") return play("bad")
    clearTimeout(dim.current)
    setLit(pad)
    tone(PADS[pad].note, 0.2)
    dim.current = window.setTimeout(() => setLit(null), 220)
    if (roundDone(next)) offer(next.sequence.length)
  }

  const message =
    game.state === "idle" ? "Press Start, watch, then repeat."
    : game.state === "over" ? `Wrong pad. You repeated ${plural(rounds(game), "round")}.`
    : game.state === "watch" ? (lit === null ? "Watch." : `Watch: pad ${lit + 1}`)
    : roundDone(game) ? "Good." : `Your turn: ${game.at} of ${game.sequence.length}.`

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Round", game.sequence.length], ["Best", best ?? 0]]}>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setGame(nextRound(idle))
            root.current?.querySelector<HTMLElement>("[data-play]")?.focus()
          }}
        >
          {game.state === "idle" ? "Start" : "Start again"}
        </button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div
          className="g-grid simon"
          role="group"
          aria-label="Pads. Keys 1 to 4 press them."
          data-state={game.state}
          onKeyDown={(e) => {
            const pad = Number(e.key) - 1
            if (e.altKey || e.ctrlKey || e.metaKey || !PADS[pad]) return
            e.preventDefault()
            hit(pad)
          }}
        >
          {PADS.map((p, i) => (
            <button key={p.shape} type="button" className="g-pad-btn" data-pad={i} data-play={i === 0 || undefined} data-lit={lit === i || undefined} aria-label={`Pad ${i + 1}, ${p.shape}`} onClick={() => hit(i)}>
              <span className="g-shape" data-shape={p.shape} aria-hidden="true" />
              <span aria-hidden="true">{i + 1}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
