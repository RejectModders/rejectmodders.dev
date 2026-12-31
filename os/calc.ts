// The calculator's sums, worked out by a small parser (never eval): + - × ÷,
// brackets, a minus sign in front and % meaning a hundredth.

/** The value of an expression, or null when it cannot be worked out. */
export function evaluate(input: string): number | null {
  const tokens = input.replace(/\s+/g, "").match(/\d+\.?\d*(?:e[+-]\d+)?|\.\d+|[-+×÷%()]|./g) ?? []
  // Far more than anyone types, and it keeps the nesting shallow.
  if (tokens.length > 200) return null
  let at = 0
  const peek = () => tokens[at]

  const sum = (): number => {
    let value = product()
    while (peek() === "+" || peek() === "-") value = tokens[at++] === "+" ? value + product() : value - product()
    return value
  }
  const product = (): number => {
    let value = unary()
    while (peek() === "×" || peek() === "÷") value = tokens[at++] === "×" ? value * unary() : value / unary()
    return value
  }
  const unary = (): number => {
    if (peek() === "-") {
      at++
      return -unary()
    }
    let value: number
    const token = tokens[at++]
    if (token === "(") {
      value = sum()
      // A bracket left open at the end is closed for you.
      if (peek() === ")") at++
      else if (at < tokens.length) return NaN
    } else value = /^\.?\d/.test(token ?? "") ? Number(token) : NaN
    while (peek() === "%") {
      at++
      value /= 100
    }
    return value
  }

  const value = sum()
  return at === tokens.length && Number.isFinite(value) ? value : null
}

/** Twelve significant digits hides the usual binary fraction noise, which whole numbers do not have. */
export const format = (value: number) => String(Number.isSafeInteger(value) ? value : Number(value.toPrecision(12)))
