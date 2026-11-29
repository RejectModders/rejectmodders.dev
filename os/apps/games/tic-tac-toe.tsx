"use client"

import { useEffect, useRef, useState } from "react"
import { bestMove, emptyBoard, outcome, winningLine, type Board, type Mark } from "../../games/tictactoe"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { GameBar, Status, useRovingGrid } from "./kit"

export default function TicTacToe() {
  const [{ board, starter }, setRound] = useState<{ board: Board; starter: Mark }>({ board: emptyBoard(), starter: "X" })
  const [tally, setTally] = useState({ X: 0, O: 0, draw: 0 })
  const root = useRef<HTMLDivElement>(null)
  const cell = useRovingGrid(3, 9)
  useAppFocus(root)

  const result = outcome(board)
  const line = winningLine(board)
  const placed = board.filter(Boolean).length
  const turn: Mark = placed % 2 === 0 ? starter : starter === "X" ? "O" : "X"

  function place(at: number, mark: Mark) {
    if (result || board[at] || mark !== turn) return
    const next = board.with(at, mark)
    setRound({ board: next, starter })
    const end = outcome(next)
    if (end) setTally((t) => ({ ...t, [end]: t[end] + 1 }))
    play(end === "X" ? "win" : end === "O" ? "bad" : "move")
  }

  const reply = useRef(place)
  useEffect(() => {
    reply.current = place
  })
  useEffect(() => {
    if (turn !== "O" || result) return
    const id = setTimeout(() => reply.current(bestMove(board, "O"), "O"), 400)
    return () => clearTimeout(id)
  }, [turn, result, board])

  const message = result === "draw" ? "A draw. Nobody beats this opponent." : result === "X" ? "You win!" : result === "O" ? "The computer wins." : turn === "X" ? "Your turn. You are X." : "The computer is thinking."

  return (
    <div ref={root} className="g">
      <GameBar stats={[["You", tally.X], ["Draws", tally.draw], ["Computer", tally.O]]}>
        <button type="button" className="btn" onClick={() => setRound({ board: emptyBoard(), starter: starter === "X" ? "O" : "X" })}>
          {result ? "Next round" : "New round"}
        </button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div className="g-grid ttt" role="group" aria-label="Tic-Tac-Toe board">
          {board.map((mark, i) => (
            <button
              key={i}
              {...cell(i)}
              type="button"
              className="g-cell"
              data-mark={mark ?? undefined}
              data-line={line?.includes(i) || undefined}
              aria-label={`Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: ${mark ?? "empty"}`}
              onClick={() => place(i, "X")}
            >
              {mark}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
