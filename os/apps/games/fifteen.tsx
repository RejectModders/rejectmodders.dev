"use client"

import { useRef, useState, type CSSProperties } from "react"
import { newFifteen, push, slide, solved, type Fifteen } from "../../games/fifteen"
import type { Dir } from "../../games/grid"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { Choice, clockText, GameBar, onDirKey, Status, useBest, useSeconds, useSwipe } from "./kit"

const SIZES = [["3", "3 by 3"], ["4", "4 by 4"], ["5", "5 by 5"]] as const
type Size = (typeof SIZES)[number][0]

export default function FifteenPuzzle() {
  const [size, setSize] = useState<Size>("4")
  const [game, setGame] = useState(() => newFifteen(4))
  const done = solved(game)
  const [seconds, resetClock] = useSeconds(game.moves > 0 && !done)
  const [best, offer] = useBest(`fifteen:${size}`, true)
  const root = useRef<HTMLDivElement>(null)
  useAppFocus(root)

  function start(next: Size = size) {
    setSize(next)
    setGame(newFifteen(Number(next)))
    resetClock()
  }

  function apply(next: Fifteen) {
    if (done || next === game) return
    setGame(next)
    if (solved(next)) {
      play("win")
      offer(next.moves)
    } else play("move")
  }

  const dir = (d: Dir) => apply(push(game, d))
  const swipe = useSwipe(dir)
  const rows = Array.from({ length: game.size }, (_, r) => game.tiles.slice(r * game.size, (r + 1) * game.size).map((v) => v || "gap").join(" "))

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Moves", game.moves], ["Time", clockText(seconds)], ["Best", best ?? "none"]]}>
        <Choice label="Board size" value={size} options={SIZES} onChange={start} />
        <button type="button" className="btn" onClick={() => start()}>Shuffle</button>
      </GameBar>
      <Status>{done ? `Solved in ${game.moves} moves.` : "Put the numbers in order, gap last."}</Status>
      <div className="g-field">
        <div
          className="g-grid fifteen"
          role="group"
          tabIndex={0}
          data-play
          data-state={done ? "won" : "playing"}
          style={{ "--cols": game.size, "--rows": game.size } as CSSProperties}
          aria-label={`Sliding puzzle. Arrow keys move a tile into the gap. ${rows.map((r, i) => `Row ${i + 1}: ${r}.`).join(" ")}`}
          onKeyDown={onDirKey(dir)}
          {...swipe}
        >
          {game.tiles.map((v, i) =>
            v ? (
              // The arrows are the keyboard way, so tiles stay out of the Tab order.
              <button key={v} type="button" tabIndex={-1} className="g-cell" data-home={v === i + 1 || undefined} aria-label={`Tile ${v}`} onClick={() => apply(slide(game, i))}>
                {v}
              </button>
            ) : (
              <span key="gap" />
            ),
          )}
        </div>
      </div>
    </div>
  )
}
