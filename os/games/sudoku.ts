import { shuffle, type Rand } from "./grid"

// A grid is 81 numbers read row by row, 0 for an empty square.
export const SUDOKU_LEVELS = { easy: { label: "Easy", clues: 40 }, medium: { label: "Medium", clues: 32 }, hard: { label: "Hard", clues: 26 } } as const
export type SudokuLevel = keyof typeof SUDOKU_LEVELS

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9]
const rowOf = (i: number) => Math.floor(i / 9)
const colOf = (i: number) => i % 9
const boxOf = (i: number) => Math.floor(i / 27) * 3 + Math.floor((i % 9) / 3)

/** The twenty squares that may not repeat this square's digit. */
export const PEERS = Array.from({ length: 81 }, (_, i) =>
  Array.from({ length: 81 }, (_, j) => j).filter((j) => j !== i && (rowOf(i) === rowOf(j) || colOf(i) === colOf(j) || boxOf(i) === boxOf(j))),
)

const options = (grid: number[], i: number) => {
  const used = new Set(PEERS[i].map((j) => grid[j]))
  return DIGITS.filter((d) => !used.has(d))
}

/**
 * Searches for solutions, stopping at `limit`. Returns how many it found and
 * leaves the last one in `found`.
 */
export function solve(grid: number[], limit = 2, rand?: Rand): { count: number; found: number[] | null } {
  const work = [...grid]
  let count = 0
  let found: number[] | null = null
  const search = () => {
    // The square with the fewest choices first keeps the search small.
    let at = -1
    let best: number[] = []
    for (let i = 0; i < 81; i++) {
      if (work[i]) continue
      const o = options(work, i)
      if (at < 0 || o.length < best.length) {
        at = i
        best = o
        if (o.length < 2) break
      }
    }
    if (at < 0) {
      count++
      found = [...work]
      return
    }
    for (const d of rand ? shuffle(best, rand) : best) {
      work[at] = d
      search()
      if (count >= limit) break
    }
    work[at] = 0
  }
  search()
  return { count, found }
}

export function newSudoku(level: SudokuLevel, rand: Rand = Math.random) {
  const solution = solve(Array<number>(81).fill(0), 1, rand).found!
  const puzzle = [...solution]
  let clues = 81
  // Squares are cleared in mirrored pairs, only while one answer remains.
  for (const i of shuffle(Array.from({ length: 41 }, (_, n) => n), rand)) {
    if (clues <= SUDOKU_LEVELS[level].clues) break
    const pair = [...new Set([i, 80 - i])]
    const kept = pair.map((j) => puzzle[j])
    pair.forEach((j) => (puzzle[j] = 0))
    if (solve(puzzle).count === 1) clues -= pair.length
    else pair.forEach((j, n) => (puzzle[j] = kept[n]))
  }
  return { puzzle, solution }
}

/** Squares whose digit repeats in a row, column or box. */
export const conflicts = (grid: number[]) => new Set(grid.flatMap((d, i) => (d && PEERS[i].some((j) => grid[j] === d) ? [i] : [])))

export const complete = (grid: number[]) => grid.every(Boolean) && conflicts(grid).size === 0
