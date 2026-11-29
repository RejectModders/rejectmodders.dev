import { whole, type Dir, type Rand } from "./grid"

export const SIZE = 4

export interface Slide {
  tiles: number[]
  score: number
  /** A 2048 tile has been made. Play may carry on. */
  won: boolean
  over: boolean
}

/** Pushes one line towards its start, merging each tile at most once. */
export function slideLine(line: number[]) {
  const values = line.filter(Boolean)
  const out: number[] = []
  let gained = 0
  for (let i = 0; i < values.length; i++) {
    if (values[i] === values[i + 1]) {
      out.push(values[i] * 2)
      gained += values[i] * 2
      i++
    } else out.push(values[i])
  }
  while (out.length < line.length) out.push(0)
  return { line: out, gained }
}

function spawn(tiles: number[], rand: Rand) {
  const free = tiles.flatMap((v, i) => (v ? [] : [i]))
  if (!free.length) return tiles
  return tiles.with(free[whole(free.length, rand)], rand() < 0.9 ? 2 : 4)
}

/** The indexes of each row or column, ordered from the edge being pushed against. */
function lanes(dir: Dir) {
  return Array.from({ length: SIZE }, (_, a) => {
    const lane = Array.from({ length: SIZE }, (_, b) => (dir === "left" || dir === "right" ? a * SIZE + b : b * SIZE + a))
    return dir === "right" || dir === "down" ? lane.reverse() : lane
  })
}

export const canMove = (tiles: number[]) =>
  tiles.includes(0) || lanes("left").concat(lanes("up")).some((l) => l.some((at, i) => i > 0 && tiles[at] === tiles[l[i - 1]]))

export const new2048 = (rand: Rand = Math.random): Slide => ({
  tiles: spawn(spawn(Array<number>(SIZE * SIZE).fill(0), rand), rand),
  score: 0,
  won: false,
  over: false,
})

export function move(game: Slide, dir: Dir, rand: Rand = Math.random): Slide {
  if (game.over) return game
  const tiles = [...game.tiles]
  let gained = 0
  for (const lane of lanes(dir)) {
    const next = slideLine(lane.map((at) => game.tiles[at]))
    gained += next.gained
    lane.forEach((at, i) => (tiles[at] = next.line[i]))
  }
  if (tiles.every((v, i) => v === game.tiles[i])) return game
  const after = spawn(tiles, rand)
  return { tiles: after, score: game.score + gained, won: game.won || after.some((v) => v >= 2048), over: !canMove(after) }
}
