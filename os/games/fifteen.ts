import { neighbours, STEPS, whole, type Dir, type Rand } from "./grid"

export interface Fifteen {
  size: number
  /** Tile numbers row by row, 0 for the gap. */
  tiles: number[]
  moves: number
}

export const solved = (g: Fifteen) => g.tiles.every((v, i) => v === (i + 1) % g.tiles.length)

/** Moves every tile between the chosen one and the gap one step towards the gap. */
export function slide(game: Fifteen, at: number): Fifteen {
  const { size } = game
  const gap = game.tiles.indexOf(0)
  const sameRow = Math.floor(at / size) === Math.floor(gap / size)
  if (at === gap || (!sameRow && at % size !== gap % size)) return game
  const stride = (sameRow ? 1 : size) * Math.sign(at - gap)
  const tiles = [...game.tiles]
  let moved = 0
  for (let i = gap; i !== at; i += stride) {
    tiles[i] = tiles[i + stride]
    moved++
  }
  tiles[at] = 0
  return { size, tiles, moves: game.moves + moved }
}

/** An arrow moves the tile beside the gap in that direction. */
export function push(game: Fifteen, dir: Dir): Fifteen {
  const gap = game.tiles.indexOf(0)
  const [dx, dy] = STEPS[dir]
  const x = (gap % game.size) - dx
  const y = Math.floor(gap / game.size) - dy
  if (x < 0 || y < 0 || x >= game.size || y >= game.size) return game
  return slide(game, y * game.size + x)
}

/** Shuffled by playing random moves backwards, so every deal can be solved. */
export function newFifteen(size = 4, rand: Rand = Math.random): Fifteen {
  let tiles = Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size))
  let last = -1
  for (let n = 0; n < size * size * 20 || solved({ size, tiles, moves: 0 }); n++) {
    const gap = tiles.indexOf(0)
    const choices = neighbours(size, size, gap).filter((i) => i !== last)
    const from = choices[whole(choices.length, rand)]
    tiles = tiles.with(gap, tiles[from]).with(from, 0)
    last = gap
  }
  return { size, tiles, moves: 0 }
}
