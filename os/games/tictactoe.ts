import { whole, type Rand } from "./grid"

export type Mark = "X" | "O"
export type Board = (Mark | null)[]

export const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]

export const emptyBoard = (): Board => Array<Mark | null>(9).fill(null)

export const winningLine = (b: Board) => LINES.find(([x, y, z]) => b[x] && b[x] === b[y] && b[x] === b[z]) ?? null

export function outcome(b: Board): Mark | "draw" | null {
  const line = winningLine(b)
  if (line) return b[line[0]]
  return b.every(Boolean) ? "draw" : null
}

const other = (m: Mark): Mark => (m === "X" ? "O" : "X")

const seen = new Map<string, number>()

/** Score of a position for the player about to move; sooner wins count more. */
function value(b: Board, mover: Mark): number {
  const key = `${mover}${b.map((c) => c ?? "-").join("")}`
  const known = seen.get(key)
  if (known !== undefined) return known
  const result = outcome(b)
  // The previous move is the only one that can have won.
  const score =
    result === "draw" ? 0
    : result ? -(1 + b.filter((c) => !c).length)
    : Math.max(...b.flatMap((cell, i) => (cell ? [] : [-value(b.with(i, mover), other(mover))])))
  seen.set(key, score)
  return score
}

/** A perfect move, chosen at random among the equally good ones. */
export function bestMove(b: Board, mover: Mark, rand: Rand = Math.random): number {
  const moves = b.flatMap((cell, i) => (cell ? [] : [{ i, score: -value(b.with(i, mover), other(mover)) }]))
  const top = Math.max(...moves.map((m) => m.score))
  const best = moves.filter((m) => m.score === top)
  return best.length ? best[whole(best.length, rand)].i : -1
}
