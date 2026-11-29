"use client"

import { useRef, useState } from "react"
import { complete, conflicts, newSudoku, PEERS, SUDOKU_LEVELS, type SudokuLevel } from "../../games/sudoku"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { Choice, clockText, GameBar, Status, useBest, useRovingGrid, useSeconds } from "./kit"

const levels = Object.entries(SUDOKU_LEVELS).map(([id, l]) => [id as SudokuLevel, l.label] as const)
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]

function deal(level: SudokuLevel) {
  const { puzzle } = newSudoku(level)
  return { puzzle, grid: puzzle, notes: puzzle.map(() => [] as number[]) }
}

export default function Sudoku() {
  const [level, setLevel] = useState<SudokuLevel>("easy")
  const [game, setGame] = useState(() => deal("easy"))
  const [at, setAt] = useState(0)
  const [noting, setNoting] = useState(false)
  const done = complete(game.grid)
  const [seconds, resetClock] = useSeconds(!done)
  const [best, offer] = useBest(`sudoku:${level}`, true)
  const root = useRef<HTMLDivElement>(null)
  const cell = useRovingGrid(9, 81)
  useAppFocus(root)
  const wrong = conflicts(game.grid)

  function start(next: SudokuLevel = level) {
    setLevel(next)
    setGame(deal(next))
    resetClock()
  }

  /** Writes a digit, or 0 to clear, into the chosen square. */
  function write(digit: number, i = at) {
    if (done || game.puzzle[i]) return
    if (noting && digit) {
      if (game.grid[i]) return
      const has = game.notes[i].includes(digit)
      const marks = has ? game.notes[i].filter((d) => d !== digit) : [...game.notes[i], digit].sort()
      return setGame({ ...game, notes: game.notes.with(i, marks) })
    }
    const grid = game.grid.with(i, game.grid[i] === digit ? 0 : digit)
    // A placed digit rubs out the matching pencil marks it rules out.
    const notes = game.notes.map((marks, j) => (j === i ? [] : grid[i] && PEERS[i].includes(j) ? marks.filter((d) => d !== grid[i]) : marks))
    setGame({ ...game, grid, notes })
    if (complete(grid)) {
      play("win")
      offer(Math.max(1, seconds))
    } else play(conflicts(grid).has(i) ? "bad" : "move")
  }

  const left = (digit: number) => 9 - game.grid.filter((d) => d === digit).length
  const message = done ? `Solved in ${clockText(seconds)}.` : wrong.size ? "Marked squares repeat a digit." : "Fill every row, column and box with 1 to 9."

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Time", clockText(seconds)], ["Best", best === null ? "none" : clockText(best)]]}>
        <Choice label="Difficulty" value={level} options={levels} onChange={start} />
        <button type="button" className="btn" onClick={() => start()}>New puzzle</button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div className="g-grid sudoku" role="group" aria-label="Sudoku grid" data-state={done ? "won" : "playing"}>
          {game.grid.map((digit, i) => {
            const props = cell(i)
            const given = Boolean(game.puzzle[i])
            const what = digit ? `${digit}${given ? ", given" : ""}${wrong.has(i) ? ", repeats" : ""}` : game.notes[i].length ? `notes ${game.notes[i].join(" ")}` : "empty"
            return (
              <button
                key={i}
                {...props}
                type="button"
                className="g-cell"
                data-given={given || undefined}
                data-wrong={wrong.has(i) || undefined}
                data-peer={PEERS[at].includes(i) || undefined}
                data-same={(digit && digit === game.grid[at]) || undefined}
                data-at={i === at || undefined}
                aria-label={`Row ${Math.floor(i / 9) + 1}, column ${(i % 9) + 1}: ${what}`}
                onFocus={() => {
                  setAt(i)
                  props.onFocus()
                }}
                onClick={() => setAt(i)}
                onKeyDown={(e) => {
                  if (e.altKey || e.ctrlKey || e.metaKey) return
                  if (/^[1-9]$/.test(e.key)) write(Number(e.key), i)
                  else if (e.key === "0" || e.key === "Backspace" || e.key === "Delete") write(0, i)
                  else if (e.key.toLowerCase() === "n") setNoting((n) => !n)
                  else return props.onKeyDown(e)
                  e.preventDefault()
                }}
              >
                {digit || (
                  <span className="g-notes" aria-hidden="true">
                    {game.notes[i].length ? DIGITS.map((d) => <span key={d}>{game.notes[i].includes(d) ? d : ""}</span>) : null}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      </div>
      <div className="g-numbers" role="group" aria-label="Number pad">
        <div className="g-digits">
          {/* Dimmed, not disabled, so a button keeps the focus once its digit is used up. */}
          {DIGITS.map((d) => (
            <button key={d} type="button" className="btn" aria-disabled={done || left(d) < 1} aria-label={`Enter ${d}`} onClick={() => write(d)}>
              {d}
            </button>
          ))}
        </div>
        <button type="button" className="btn" aria-pressed={noting} onClick={() => setNoting((n) => !n)}>Notes</button>
        <button type="button" className="btn" onClick={() => write(0)}>Erase</button>
      </div>
    </div>
  )
}
