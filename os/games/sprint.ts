import { whole, type Rand } from "./grid"

export const SPRINT_SECONDS = 60

export interface Question {
  text: string
  answer: number
}

/** Harder every five right answers: bigger numbers, then times and division. */
export function question(solved: number, rand: Rand = Math.random): Question {
  const level = Math.min(4, Math.floor(solved / 5))
  const ops = ["+", "-", "×", "÷"].slice(0, level < 1 ? 2 : level < 2 ? 3 : 4)
  const op = ops[whole(ops.length, rand)]
  const between = (low: number, high: number) => low + whole(high - low + 1, rand)
  const big = 10 + level * 20
  if (op === "+") {
    const a = between(2, big)
    const b = between(2, big)
    return { text: `${a} + ${b}`, answer: a + b }
  }
  if (op === "-") {
    const a = between(2, big)
    const b = between(1, a)
    return { text: `${a} - ${b}`, answer: a - b }
  }
  const a = between(2, 6 + level * 2)
  const b = between(2, 9)
  return op === "×" ? { text: `${a} × ${b}`, answer: a * b } : { text: `${a * b} ÷ ${b}`, answer: a }
}
