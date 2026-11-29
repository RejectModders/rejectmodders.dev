// A 160 by 100 court, whatever size it is drawn at. Speeds are per second.
import type { Rand } from "./grid"

export const COURT = { w: 160, h: 100, paddle: 20, thick: 3, inset: 4, ball: 2, target: 7 }
const PLAYER_SPEED = 90
const CPU_SPEED = 52
const SERVE = 70
const TOP_SPEED = 150

export interface Pong {
  /** Top edge of each paddle. */
  you: number
  cpu: number
  ball: { x: number; y: number; vx: number; vy: number }
  score: [you: number, cpu: number]
  /** Where on its paddle the computer is aiming this rally: its mistake. */
  aim: number
  over: boolean
}

export interface Controls {
  up: boolean
  down: boolean
  /** Where a finger or the mouse wants the middle of the paddle. */
  at: number | null
}

const clamp = (v: number) => Math.max(0, Math.min(COURT.h - COURT.paddle, v))

function serve(toward: 1 | -1, rand: Rand) {
  const angle = (rand() - 0.5) * 0.9
  return { x: COURT.w / 2, y: COURT.h / 2, vx: toward * SERVE * Math.cos(angle), vy: SERVE * Math.sin(angle) }
}

export function newPong(rand: Rand = Math.random): Pong {
  const middle = (COURT.h - COURT.paddle) / 2
  return { you: middle, cpu: middle, ball: serve(rand() < 0.5 ? -1 : 1, rand), score: [0, 0], aim: 0, over: false }
}

/** Advances the game by dt seconds. Keep dt small, as the caller's frames are. */
export function tick(game: Pong, input: Controls, dt: number, rand: Rand = Math.random): Pong {
  if (game.over) return game
  const reach = PLAYER_SPEED * dt
  let you = game.you
  if (input.up) you -= reach
  if (input.down) you += reach
  if (input.at !== null && !input.up && !input.down) you += Math.max(-reach * 2, Math.min(reach * 2, input.at - COURT.paddle / 2 - you))
  you = clamp(you)

  const b = { ...game.ball }
  // The computer only chases a ball coming its way, and not quite fast enough.
  const goal = b.vx > 0 ? b.y + game.aim : COURT.h / 2
  const cpu = clamp(game.cpu + Math.max(-CPU_SPEED * dt, Math.min(CPU_SPEED * dt, goal - COURT.paddle / 2 - game.cpu)))
  let aim = game.aim

  const before = b.x
  b.x += b.vx * dt
  b.y += b.vy * dt
  if (b.y < COURT.ball) b.y = 2 * COURT.ball - b.y, (b.vy = Math.abs(b.vy))
  if (b.y > COURT.h - COURT.ball) b.y = 2 * (COURT.h - COURT.ball) - b.y, (b.vy = -Math.abs(b.vy))

  // A paddle hit is the ball crossing its face, so a fast ball cannot slip through.
  const left = COURT.inset + COURT.thick + COURT.ball
  const right = COURT.w - left
  const face = b.vx < 0 ? left : right
  const paddle = b.vx < 0 ? you : cpu
  const crossed = b.vx < 0 ? before >= face && b.x < face : before <= face && b.x > face
  if (crossed && b.y >= paddle - COURT.ball && b.y <= paddle + COURT.paddle + COURT.ball) {
    // Hitting away from the middle of the paddle sends the ball off at an angle.
    const off = Math.max(-1, Math.min(1, (b.y - paddle - COURT.paddle / 2) / (COURT.paddle / 2)))
    const speed = Math.min(TOP_SPEED, Math.hypot(b.vx, b.vy) * 1.06)
    const angle = off * 1.0
    b.vx = (b.vx < 0 ? 1 : -1) * speed * Math.cos(angle)
    b.vy = speed * Math.sin(angle)
    b.x = face
    aim = (rand() - 0.5) * COURT.paddle * 1.5
  }

  const score: [number, number] = [...game.score]
  if (b.x < -COURT.ball) score[1]++
  else if (b.x > COURT.w + COURT.ball) score[0]++
  else return { ...game, you, cpu, ball: b, aim }
  const over = Math.max(...score) >= COURT.target
  return { you, cpu, ball: serve(b.x < 0 ? 1 : -1, rand), score, aim, over }
}
