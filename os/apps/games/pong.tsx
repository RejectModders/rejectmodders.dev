"use client"

import { useEffect, useRef, useState, type PointerEvent } from "react"
import { COURT, newPong, tick, type Controls } from "../../games/pong"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { DirPad, GameBar, Status, useAutoPause } from "./kit"

export default function Pong() {
  const [game, setGame] = useState(() => newPong())
  const [running, setRunning] = useState(false)
  const [started, setStarted] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const input = useRef<Controls>({ up: false, down: false, at: null })
  const latest = useRef(game)
  useAppFocus(root)
  const away = useAutoPause(() => {
    input.current = { up: false, down: false, at: null }
    setRunning(false)
  })

  useEffect(() => {
    latest.current = game
  })

  useEffect(() => {
    if (!running) return
    let now = latest.current
    let then = performance.now()
    let frame = requestAnimationFrame(function step(time) {
      const next = tick(now, input.current, Math.min(0.033, Math.max(0, (time - then) / 1000)))
      then = time
      if (next.score !== now.score) play(next.score[0] > now.score[0] ? "good" : "bad")
      else if (next.ball.vx * now.ball.vx < 0) play("move")
      now = next
      setGame(next)
      if (next.over) {
        setRunning(false)
        play(next.score[0] > next.score[1] ? "win" : "bad")
      } else frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [running])

  function go() {
    if (game.over) {
      latest.current = newPong()
      setGame(latest.current)
    }
    setStarted(true)
    setRunning(true)
    board.current?.focus({ preventScroll: true })
  }

  function aim(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    input.current.at = ((e.clientY - r.top) / r.height) * COURT.h
  }

  /** One press of an on screen button, for taps and keyboard activation. */
  const nudge = (way: -1 | 1) => {
    input.current.at = Math.max(0, Math.min(COURT.h, (input.current.at ?? game.you + COURT.paddle / 2) + way * 16))
    if (!running && !game.over) go()
  }

  const [you, cpu] = game.score
  const message = game.over
    ? `${you > cpu ? "You win" : "The computer wins"} ${you} to ${cpu}.`
    : running ? `First to ${COURT.target}.` : started ? "Paused." : "Move with the arrows, W and S, or drag. Press Start."

  return (
    <div ref={root} className="g">
      <GameBar stats={[["You", you], ["Computer", cpu]]}>
        <button
          type="button"
          className="btn"
          disabled={!running}
          onClick={() => {
            setRunning(false)
            board.current?.focus({ preventScroll: true })
          }}
        >
          Pause
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => {
            setRunning(false)
            setStarted(false)
            setGame(newPong())
          }}
        >
          New game
        </button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field" {...away}>
        <div
          ref={board}
          className="g-court"
          style={{ "--cols": 16, "--rows": 10 } as React.CSSProperties}
          role="group"
          tabIndex={0}
          data-play
          data-state={running ? "running" : game.over ? "over" : "paused"}
          aria-label="Pong court. Up and Down or W and S move your paddle, Space pauses."
          onKeyDown={(e) => {
            const key = e.key.toLowerCase()
            if (e.altKey || e.ctrlKey || e.metaKey) return
            if (key === "arrowup" || key === "w") input.current = { ...input.current, up: true, at: null }
            else if (key === "arrowdown" || key === "s") input.current = { ...input.current, down: true, at: null }
            else if (key === " " || key === "p" || (key === "enter" && e.target === e.currentTarget)) {
              if (running) setRunning(false)
              else go()
            } else return
            e.preventDefault()
            if (!running && !game.over && key !== " " && key !== "p" && key !== "enter") go()
          }}
          onKeyUp={(e) => {
            const key = e.key.toLowerCase()
            if (key === "arrowup" || key === "w") input.current.up = false
            if (key === "arrowdown" || key === "s") input.current.down = false
          }}
          onPointerDown={aim}
          onPointerMove={aim}
        >
          <svg viewBox={`0 0 ${COURT.w} ${COURT.h}`} aria-hidden="true">
            <line className="g-net" x1={COURT.w / 2} y1="0" x2={COURT.w / 2} y2={COURT.h} />
            <rect className="g-head" x={COURT.inset} y={game.you} width={COURT.thick} height={COURT.paddle} />
            <rect className="g-body" x={COURT.w - COURT.inset - COURT.thick} y={game.cpu} width={COURT.thick} height={COURT.paddle} />
            <rect className="g-food" x={game.ball.x - COURT.ball} y={game.ball.y - COURT.ball} width={COURT.ball * 2} height={COURT.ball * 2} />
          </svg>
          {!running && (
            <div className="g-cover">
              <button type="button" className="btn btn-primary" onClick={go}>{game.over ? "Play again" : started ? "Resume" : "Start"}</button>
            </div>
          )}
        </div>
      </div>
      <DirPad keys={["up", "down"]} onDir={(d) => nudge(d === "up" ? -1 : 1)} />
    </div>
  )
}
