"use client"

import { useRef, useState } from "react"
import type { Dir } from "../../games/grid"
import { newSnake, pace, step, turn } from "../../games/snake"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { DirPad, GameBar, onDirKey, Status, useAutoPause, useBest, useInterval, useSwipe } from "./kit"

export default function Snake() {
  const [game, setGame] = useState(() => newSnake())
  const [running, setRunning] = useState(false)
  const [started, setStarted] = useState(false)
  const [best, offer] = useBest("snake")
  const root = useRef<HTMLDivElement>(null)
  const board = useRef<HTMLDivElement>(null)
  const over = game.state !== "playing"
  useAppFocus(root)
  const away = useAutoPause(() => setRunning(false))

  useInterval(() => {
    const next = step(game)
    setGame(next)
    if (next.score > game.score) play("good")
    if (next.state === "playing") return
    setRunning(false)
    offer(next.score)
    play(next.state === "won" ? "win" : "bad")
  }, running && !over ? pace(game.score) : null)

  function go() {
    if (over) setGame(newSnake())
    setStarted(true)
    setRunning(true)
    board.current?.focus({ preventScroll: true })
  }

  function steer(dir: Dir) {
    if (over) return
    setGame((g) => turn(g, dir))
    setStarted(true)
    setRunning(true)
  }

  const swipe = useSwipe(steer)
  const message = over
    ? `${game.state === "won" ? "You filled the board." : "Crashed."} Score ${game.score}.`
    : running ? "Eat the squares. Walls and your own tail end the run." : started ? "Paused." : "Press an arrow key or Start."

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Score", game.score], ["Best", best ?? 0]]}>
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
        <button type="button" className="btn" onClick={() => { setGame(newSnake()); setRunning(false); setStarted(false) }}>New game</button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field" {...away}>
        <div
          ref={board}
          className="g-court"
          style={{ "--cols": game.cols, "--rows": game.rows } as React.CSSProperties}
          role="group"
          tabIndex={0}
          data-play
          data-state={running ? "running" : over ? game.state : "paused"}
          aria-label="Snake board. Arrow keys or WASD steer, Space or P pauses."
          onKeyDown={(e) => {
            if (e.key === " " || e.key.toLowerCase() === "p" || (e.key === "Enter" && e.target === e.currentTarget)) {
              e.preventDefault()
              if (running) setRunning(false)
              else go()
              return
            }
            onDirKey(steer)(e)
          }}
          {...swipe}
        >
          <svg viewBox={`0 0 ${game.cols} ${game.rows}`} aria-hidden="true" shapeRendering="crispEdges">
            {game.food >= 0 && <rect className="g-food" x={(game.food % game.cols) + 0.15} y={Math.floor(game.food / game.cols) + 0.15} width="0.7" height="0.7" />}
            {game.body.map((at, i) => (
              <rect key={at} className={i ? "g-body" : "g-head"} x={(at % game.cols) + 0.05} y={Math.floor(at / game.cols) + 0.05} width="0.9" height="0.9" />
            ))}
          </svg>
          {!running && (
            <div className="g-cover">
              <button type="button" className="btn btn-primary" onClick={go}>{over ? "Play again" : started ? "Resume" : "Start"}</button>
            </div>
          )}
        </div>
      </div>
      <DirPad onDir={steer} />
    </div>
  )
}
