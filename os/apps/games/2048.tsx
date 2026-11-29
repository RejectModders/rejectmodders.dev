"use client"

import { useRef, useState } from "react"
import { move, new2048, SIZE } from "../../games/g2048"
import type { Dir } from "../../games/grid"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { DirPad, GameBar, onDirKey, Status, useBest, useSwipe } from "./kit"

export default function Game2048() {
  const [game, setGame] = useState(() => new2048())
  const [best, offer] = useBest("2048")
  const root = useRef<HTMLDivElement>(null)
  useAppFocus(root)

  function slide(dir: Dir) {
    const next = move(game, dir)
    if (next === game) return
    setGame(next)
    offer(next.score)
    play(next.over ? "bad" : next.won && !game.won ? "win" : next.score > game.score ? "good" : "move")
  }

  const swipe = useSwipe(slide)
  const rows = Array.from({ length: SIZE }, (_, r) => game.tiles.slice(r * SIZE, (r + 1) * SIZE).map((v) => v || "blank").join(", "))
  const message = game.over ? `No moves left. Score ${game.score}.` : game.won ? "You made 2048! Keep going if you like." : "Slide equal tiles together."

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Score", game.score], ["Best", best ?? 0]]}>
        <button type="button" className="btn" onClick={() => setGame(new2048())}>New game</button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div
          className="g-grid slide"
          role="group"
          tabIndex={0}
          data-play
          data-state={game.over ? "over" : "playing"}
          aria-label={`2048 board. Arrow keys slide the tiles. ${rows.map((r, i) => `Row ${i + 1}: ${r}.`).join(" ")}`}
          onKeyDown={onDirKey(slide)}
          {...swipe}
        >
          {game.tiles.map((v, i) => (
            <div key={i} className="g-tile" data-v={v ? Math.min(v, 4096) : undefined} aria-hidden="true">
              {v || ""}
            </div>
          ))}
        </div>
      </div>
      <DirPad onDir={slide} />
    </div>
  )
}
