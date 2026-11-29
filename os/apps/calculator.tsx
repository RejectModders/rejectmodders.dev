"use client"

import { useRef, useState } from "react"
import { evaluate, format } from "../calc"
import { useAppFocus } from "./app-focus"

const KEYS = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "-", "1", "2", "3", "+", "0", ".", "%", "="]
const NAMES: Record<string, string> = { C: "Clear", "÷": "Divide", "×": "Multiply", "-": "Subtract", "+": "Add", "=": "Equals", "%": "Percent", ".": "Decimal point", "(": "Open bracket", ")": "Close bracket" }
const TYPED: Record<string, string> = { "*": "×", x: "×", "/": "÷", Enter: "=", Escape: "C", Delete: "C", ",": "." }
const OPERATOR = /[-+×÷]/

export default function Calculator() {
  const [sum, setSum] = useState("")
  const [error, setError] = useState(false)
  /** True while the line shows an answer, so the next digit starts afresh. */
  const [done, setDone] = useState(false)
  const [tape, setTape] = useState<{ sum: string; answer: string }[]>([])
  const root = useRef<HTMLDivElement>(null)
  useAppFocus(root)

  function press(key: string) {
    setError(false)
    if (key === "C") {
      setSum("")
      setDone(false)
    } else if (key === "Backspace") {
      setSum(done ? "" : sum.slice(0, -1))
      setDone(false)
    } else if (key === "=") {
      if (!sum) return
      const value = evaluate(sum)
      if (value === null) return setError(true)
      const answer = format(value)
      setTape([{ sum, answer }, ...tape].slice(0, 30))
      setSum(answer)
      setDone(true)
    } else {
      const last = sum.at(-1) ?? ""
      // A second operator replaces what came before, except for a minus sign in front of a number.
      const swap = OPERATOR.test(key) && key !== "-" && OPERATOR.test(last)
      const base = done && /[\d.(]/.test(key) ? "" : swap ? sum.replace(/[-+×÷]+$/, "") : sum
      setSum((base + key).slice(0, 60))
      setDone(false)
    }
  }

  const preview = !done && OPERATOR.test(sum.slice(1)) ? evaluate(sum) : null

  return (
    <div
      ref={root}
      className="calc"
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return
        const key = TYPED[e.key] ?? e.key
        // Enter on a focused button presses that button.
        if (e.key === "Enter" && (e.target as Element).closest(".calc-keys button, .calc-tape button")) return
        if (!KEYS.includes(key) && key !== "Backspace") return
        e.preventDefault()
        press(key)
      }}
    >
      <div className="calc-screen" tabIndex={0} data-play role="group" aria-label="Calculator display. Type a sum and press Enter.">
        <output className="calc-sum">{sum || "0"}</output>
        <output className="calc-preview" aria-live="polite">{error ? "That does not add up" : preview === null ? " " : `= ${format(preview)}`}</output>
      </div>
      <div className="calc-keys" role="group" aria-label="Keys">
        {KEYS.map((k) => (
          <button key={k} type="button" className={k === "=" ? "btn btn-primary" : /\d|\./.test(k) ? "btn calc-digit" : "btn"} aria-label={NAMES[k]} onClick={() => press(k)}>
            {k}
          </button>
        ))}
        <button type="button" className="btn calc-wide" onClick={() => press("Backspace")}>Backspace</button>
      </div>
      <section className="calc-tape" aria-label="History">
        {tape.length === 0 && <p>Answers you work out appear here.</p>}
        <ul>
          {tape.map((t, i) => (
            <li key={`${tape.length - i}${t.sum}`}>
              <button type="button" onClick={() => { setSum(t.answer); setDone(true) }}>
                <span>{t.sum}</span> <strong>= {t.answer}</strong>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
