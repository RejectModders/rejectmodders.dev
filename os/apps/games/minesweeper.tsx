"use client"

import { useRef, useState, type CSSProperties } from "react"
import { dig, flagsLeft, MINE_LEVELS, newMines, toggleFlag, type Mines } from "../../games/minesweeper"
import { Icon } from "../../icons"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { Choice, clockText, GameBar, Status, useBest, useRovingGrid, useSeconds } from "./kit"

type Level = keyof typeof MINE_LEVELS
const levels = Object.entries(MINE_LEVELS).map(([id, l]) => [id as Level, `${l.label}, ${l.mines} mines`] as const)
const HOLD_MS = 450

export default function Minesweeper() {
  const [level, setLevel] = useState<Level>("small")
  const [game, setGame] = useState(() => newMines(MINE_LEVELS.small))
  const [flagging, setFlagging] = useState(false)
  const [seconds, resetClock] = useSeconds(game.state === "playing")
  const [best, offer] = useBest(`minesweeper:${level}`, true)
  const board = useRef<HTMLDivElement>(null)
  const hold = useRef({ timer: 0, used: false })
  const cell = useRovingGrid(game.cols, game.cells.length)
  useAppFocus(board)

  function start(next: Level = level) {
    setLevel(next)
    setGame(newMines(MINE_LEVELS[next]))
    resetClock()
  }

  function change(next: Mines) {
    if (next === game) return
    setGame(next)
    if (next.state === "won") {
      play("win")
      offer(Math.max(1, seconds))
    } else play(next.state === "lost" ? "bad" : "move")
  }

  const flag = (i: number) => change(toggleFlag(game, i))
  // An open number always digs around itself; the flag switch only changes closed squares.
  const choose = (i: number) => (flagging && !game.cells[i].open ? flag(i) : change(dig(game, i)))
  const release = () => clearTimeout(hold.current.timer)

  const message = {
    new: "Dig any square to start.",
    playing: "Numbers count the mines touching a square.",
    won: `Cleared in ${seconds} seconds.`,
    lost: "That was a mine. Start a new game to try again.",
  }[game.state]

  return (
    <div ref={board} className="g">
      <GameBar stats={[["Mines", flagsLeft(game)], ["Time", clockText(seconds)], ["Best", best === null ? "none" : clockText(best)]]}>
        <Choice label="Board size" value={level} options={levels} onChange={start} />
        <button type="button" className="btn" aria-pressed={flagging} onClick={() => setFlagging((f) => !f)}>
          <Icon name="flag" size={16} /> Flag mode
        </button>
        <button type="button" className="btn" onClick={() => start()}>New game</button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div className="g-grid mines" role="group" aria-label="Minefield" data-state={game.state} style={{ "--cols": game.cols, "--rows": game.rows } as CSSProperties}>
          {game.cells.map((c, i) => {
            const what = c.open ? (c.mine ? "mine" : c.near ? `${c.near}` : "empty") : c.flag ? "flagged" : "hidden"
            const props = cell(i)
            return (
              <button
                key={i}
                {...props}
                type="button"
                className="g-cell"
                data-open={c.open || undefined}
                data-mine={(c.open && c.mine) || undefined}
                data-near={c.open && !c.mine && c.near ? c.near : undefined}
                aria-label={`Row ${Math.floor(i / game.cols) + 1}, column ${(i % game.cols) + 1}: ${what}`}
                onKeyDown={(e) => {
                  if (e.key.toLowerCase() === "f" && !e.ctrlKey && !e.altKey && !e.metaKey) {
                    e.preventDefault()
                    flag(i)
                  } else props.onKeyDown(e)
                }}
                onClick={() => {
                  // A long press has already done its work.
                  if (hold.current.used) hold.current.used = false
                  else choose(i)
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  release()
                  if (!hold.current.used) flag(i)
                }}
                onPointerDown={(e) => {
                  hold.current.used = false
                  if (e.pointerType === "mouse") return
                  hold.current.timer = window.setTimeout(() => {
                    hold.current.used = true
                    flag(i)
                  }, HOLD_MS)
                }}
                onPointerUp={release}
                onPointerLeave={release}
                onPointerCancel={release}
              >
                {c.open ? c.mine ? <Icon name="bomb" size={16} /> : c.near || "" : c.flag ? <Icon name="flag" size={16} /> : ""}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
