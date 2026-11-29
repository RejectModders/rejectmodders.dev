import { shuffle, type Rand } from "./grid"

export const PAIRS = 8

export interface Memory {
  /** The picture on each card, as a number from 0. */
  cards: number[]
  found: boolean[]
  /** Cards turned up this turn: none, one or two. */
  up: number[]
  moves: number
}

export function newMemory(rand: Rand = Math.random): Memory {
  const pictures = Array.from({ length: PAIRS }, (_, i) => i)
  const cards = shuffle([...pictures, ...pictures], rand)
  return { cards, found: cards.map(() => false), up: [], moves: 0 }
}

export function flip(game: Memory, at: number): Memory {
  if (game.up.length === 2 || game.found[at] || game.up.includes(at)) return game
  const up = [...game.up, at]
  if (up.length < 2) return { ...game, up }
  const moves = game.moves + 1
  if (game.cards[up[0]] !== game.cards[at]) return { ...game, up, moves }
  return { ...game, found: game.found.map((f, i) => f || up.includes(i)), up: [], moves }
}

/** Turns a mismatched pair face down again. */
export const hide = (game: Memory): Memory => (game.up.length === 2 ? { ...game, up: [] } : game)

export const solved = (game: Memory) => game.found.every(Boolean)
