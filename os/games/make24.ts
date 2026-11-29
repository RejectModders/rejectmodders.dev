// Make 24: combine four numbers with the four operations until one is left
// and it is 24. Values are exact fractions, so 8 ÷ (3 - 8 ÷ 3) comes out
// right.
import { whole, type Rand } from "./grid"

export const OPS = ["+", "-", "×", "÷"] as const
export type Op = (typeof OPS)[number]

export interface Value {
  top: number
  bottom: number
  /** How the number was made, for showing the working. */
  text: string
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a) || 1)

export const num = (n: number): Value => ({ top: n, bottom: 1, text: String(n) })

export function combine(a: Value, b: Value, op: Op): Value | null {
  let top: number
  let bottom: number
  if (op === "+" || op === "-") {
    top = a.top * b.bottom + (op === "+" ? 1 : -1) * b.top * a.bottom
    bottom = a.bottom * b.bottom
  } else if (op === "×") {
    top = a.top * b.top
    bottom = a.bottom * b.bottom
  } else {
    if (!b.top) return null
    top = a.top * b.bottom
    bottom = a.bottom * b.top
  }
  const share = gcd(top, bottom) * Math.sign(bottom)
  return { top: top / share, bottom: bottom / share, text: `(${a.text} ${op} ${b.text})` }
}

export const shown = (v: Value) => (v.bottom === 1 ? String(v.top) : `${v.top}/${v.bottom}`)
export const is24 = (v: Value) => v.top === 24 && v.bottom === 1

/** One way to make 24 from these values, or null when there is none. */
export function solve(values: Value[]): string | null {
  if (values.length === 1) return is24(values[0]) ? values[0].text.replace(/^\((.*)\)$/, "$1") : null
  for (let i = 0; i < values.length; i++) {
    for (let j = 0; j < values.length; j++) {
      if (i === j) continue
      const rest = values.filter((_, n) => n !== i && n !== j)
      for (const op of OPS) {
        const made = combine(values[i], values[j], op)
        const found = made && solve([...rest, made])
        if (found) return found
      }
    }
  }
  return null
}

/** Four digits that can make 24. */
export function deal(rand: Rand = Math.random): number[] {
  for (;;) {
    const hand = Array.from({ length: 4 }, () => 1 + whole(9, rand))
    if (solve(hand.map(num))) return hand
  }
}
