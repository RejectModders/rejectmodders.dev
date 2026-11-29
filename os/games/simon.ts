import { whole, type Rand } from "./grid"

export interface Simon {
  sequence: number[]
  /** How far into the sequence the player has got this round. */
  at: number
  /** "watch" while the machine plays the sequence, "repeat" while the player does. */
  state: "idle" | "watch" | "repeat" | "over"
}

export const idle: Simon = { sequence: [], at: 0, state: "idle" }

/** Adds a step and plays the whole sequence again. */
export const nextRound = (game: Simon, rand: Rand = Math.random): Simon => ({
  sequence: [...game.sequence, whole(4, rand)],
  at: 0,
  state: "watch",
})

export const listen = (game: Simon): Simon => (game.state === "watch" ? { ...game, state: "repeat" } : game)

/** One pad pressed. When the round is complete, `at` equals the sequence length. */
export function press(game: Simon, pad: number): Simon {
  if (game.state !== "repeat" || game.at >= game.sequence.length) return game
  if (game.sequence[game.at] !== pad) return { ...game, state: "over" }
  return { ...game, at: game.at + 1 }
}

export const roundDone = (game: Simon) => game.state === "repeat" && game.at === game.sequence.length

/** Rounds fully repeated, which is the score. */
export const rounds = (game: Simon) => Math.max(0, roundDone(game) ? game.sequence.length : game.sequence.length - 1)
