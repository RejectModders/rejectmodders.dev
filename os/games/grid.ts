// Small helpers the board games share. Boards are flat arrays read row by row.

/** A random number from 0 up to 1, passed in so tests can fix the deal. */
export type Rand = () => number

export type Dir = "up" | "down" | "left" | "right"

export const STEPS: Record<Dir, [dx: number, dy: number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }

/** Arrow keys and WASD, or null for any other key. */
export function keyDir(key: string): Dir | null {
  const map: Record<string, Dir> = { arrowup: "up", w: "up", arrowdown: "down", s: "down", arrowleft: "left", a: "left", arrowright: "right", d: "right" }
  return map[key.toLowerCase()] ?? null
}

export const whole = (n: number, rand: Rand) => Math.floor(rand() * n)

export function shuffle<T>(items: readonly T[], rand: Rand): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = whole(i + 1, rand)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The cells touching one cell: four of them, or eight with corners. */
export function neighbours(cols: number, rows: number, at: number, corners = false) {
  const x = at % cols
  const y = Math.floor(at / cols)
  const out: number[] = []
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((!dx && !dy) || (!corners && dx && dy)) continue
      if (x + dx >= 0 && x + dx < cols && y + dy >= 0 && y + dy < rows) out.push((y + dy) * cols + x + dx)
    }
  }
  return out
}
