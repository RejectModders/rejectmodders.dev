import { neighbours, shuffle, type Rand } from "./grid"

export interface Cell {
  mine: boolean
  open: boolean
  flag: boolean
  /** Mines touching this cell. */
  near: number
}

export interface Mines {
  cols: number
  rows: number
  mines: number
  cells: Cell[]
  /** Mines are placed by the first dig, so that dig is always safe. */
  state: "new" | "playing" | "won" | "lost"
}

export const MINE_LEVELS = {
  small: { label: "9 by 9", cols: 9, rows: 9, mines: 10 },
  medium: { label: "12 by 12", cols: 12, rows: 12, mines: 24 },
  large: { label: "16 by 16", cols: 16, rows: 16, mines: 40 },
} as const

export function newMines({ cols, rows, mines }: { cols: number; rows: number; mines: number }): Mines {
  const cells = Array.from({ length: cols * rows }, () => ({ mine: false, open: false, flag: false, near: 0 }))
  return { cols, rows, mines, cells, state: "new" }
}

/** Places the mines away from the first dig and counts the neighbours. */
function plant(game: Mines, first: number, rand: Rand): Cell[] {
  const safe = new Set([first, ...neighbours(game.cols, game.rows, first, true)])
  const free = game.cells.map((_, i) => i).filter((i) => !safe.has(i))
  const mined = new Set(shuffle(free, rand).slice(0, game.mines))
  return game.cells.map((c, i) => ({
    ...c,
    mine: mined.has(i),
    near: neighbours(game.cols, game.rows, i, true).filter((n) => mined.has(n)).length,
  }))
}

export const flagsLeft = (game: Mines) => game.mines - game.cells.filter((c) => c.flag).length

export function toggleFlag(game: Mines, at: number): Mines {
  if (game.state === "won" || game.state === "lost" || game.cells[at].open) return game
  return { ...game, cells: game.cells.map((c, i) => (i === at ? { ...c, flag: !c.flag } : c)) }
}

/**
 * Digs one cell. Digging an open number whose flags are all placed digs the
 * rest of its neighbours.
 */
export function dig(game: Mines, at: number, rand: Rand = Math.random): Mines {
  if (game.state === "won" || game.state === "lost" || game.cells[at].flag) return game
  const cells = (game.state === "new" ? plant(game, at, rand) : game.cells).map((c) => ({ ...c }))
  const around = (i: number) => neighbours(game.cols, game.rows, i, true)
  let queue = [at]
  if (cells[at].open) {
    if (!cells[at].near || around(at).filter((n) => cells[n].flag).length !== cells[at].near) return game
    queue = around(at)
  }
  let lost = false
  while (queue.length) {
    const i = queue.pop()!
    const cell = cells[i]
    if (cell.open || cell.flag) continue
    cell.open = true
    if (cell.mine) lost = true
    else if (!cell.near) queue.push(...around(i))
  }
  if (lost) {
    cells.forEach((c) => c.mine && !c.flag && (c.open = true))
    return { ...game, cells, state: "lost" }
  }
  const won = cells.every((c) => c.open || c.mine)
  if (won) cells.forEach((c) => c.mine && (c.flag = true))
  return { ...game, cells, state: won ? "won" : "playing" }
}
