import { STEPS, whole, type Dir, type Rand } from "./grid"

export interface Snake {
  cols: number
  rows: number
  /** Cell indexes, head first. */
  body: number[]
  dir: Dir
  /** Turns waiting for their step, so two quick presses both count. */
  queue: Dir[]
  food: number
  score: number
  state: "playing" | "over" | "won"
}

const opposite: Record<Dir, Dir> = { up: "down", down: "up", left: "right", right: "left" }

function feed(cells: number, body: number[], rand: Rand) {
  const taken = new Set(body)
  const free = Array.from({ length: cells }, (_, i) => i).filter((i) => !taken.has(i))
  return free.length ? free[whole(free.length, rand)] : -1
}

export function newSnake(cols = 20, rows = 15, rand: Rand = Math.random): Snake {
  const head = Math.floor(rows / 2) * cols + Math.floor(cols / 3)
  const body = [head, head - 1, head - 2]
  return { cols, rows, body, dir: "right", queue: [], food: feed(cols * rows, body, rand), score: 0, state: "playing" }
}

export function turn(game: Snake, dir: Dir): Snake {
  const last = game.queue.at(-1) ?? game.dir
  if (dir === last || dir === opposite[last] || game.queue.length >= 2) return game
  return { ...game, queue: [...game.queue, dir] }
}

export function step(game: Snake, rand: Rand = Math.random): Snake {
  if (game.state !== "playing") return game
  const [next = game.dir, ...queue] = game.queue
  const [dx, dy] = STEPS[next]
  const x = (game.body[0] % game.cols) + dx
  const y = Math.floor(game.body[0] / game.cols) + dy
  const head = y * game.cols + x
  const eating = head === game.food
  // The tail moves out of the way unless the snake is growing.
  const solid = eating ? game.body : game.body.slice(0, -1)
  if (x < 0 || y < 0 || x >= game.cols || y >= game.rows || solid.includes(head)) {
    return { ...game, dir: next, queue, state: "over" }
  }
  const body = [head, ...solid]
  if (!eating) return { ...game, body, dir: next, queue }
  const food = feed(game.cols * game.rows, body, rand)
  return { ...game, body, dir: next, queue, food, score: game.score + 10, state: food < 0 ? "won" : "playing" }
}

/** Milliseconds between steps: a little quicker with every bite. */
export const pace = (score: number) => Math.max(70, 140 - score / 5)
