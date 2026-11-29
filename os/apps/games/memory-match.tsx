"use client"

import { useEffect, useRef, useState } from "react"
import { flip, hide, newMemory, solved } from "../../games/memory"
import { Icon, type IconName } from "../../icons"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { GameBar, Status, useBest, useRovingGrid } from "./kit"

const PICTURES: [IconName, string][] = [["heart", "heart"], ["music", "note"], ["globe", "globe"], ["bomb", "bomb"], ["moon", "moon"], ["sun", "sun"], ["snake", "snake"], ["shield", "shield"]]

export default function MemoryMatch() {
  const [game, setGame] = useState(() => newMemory())
  const [best, offer] = useBest("memory-match", true)
  const root = useRef<HTMLDivElement>(null)
  const card = useRovingGrid(4, game.cards.length)
  useAppFocus(root)
  const done = solved(game)

  // A pair that does not match stays up long enough to be remembered.
  useEffect(() => {
    if (game.up.length !== 2) return
    const id = setTimeout(() => setGame(hide), 900)
    return () => clearTimeout(id)
  }, [game.up])

  function turn(at: number) {
    const next = flip(game, at)
    if (next === game) return
    setGame(next)
    if (solved(next)) {
      play("win")
      offer(next.moves)
    } else play(next.found[at] ? "good" : "move")
  }

  const message = done ? `All pairs found in ${game.moves} turns.` : game.up.length === 2 ? "Not a pair." : "Turn over two cards."

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Turns", game.moves], ["Pairs", game.found.filter(Boolean).length / 2], ["Best", best ?? "none"]]}>
        <button type="button" className="btn" onClick={() => setGame(newMemory())}>New game</button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div className="g-grid memory" role="group" aria-label="Cards">
          {game.cards.map((picture, i) => {
            const shown = game.found[i] || game.up.includes(i)
            const [icon, name] = PICTURES[picture]
            return (
              <button
                key={i}
                {...card(i)}
                type="button"
                className="g-cell"
                data-up={shown || undefined}
                data-found={game.found[i] || undefined}
                aria-label={`Card ${i + 1}: ${shown ? name : "face down"}`}
                onClick={() => turn(i)}
              >
                {shown ? <Icon name={icon} size={32} /> : <span aria-hidden="true">?</span>}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
