"use client"

import { useEffect, useRef, useState } from "react"
import { combine, deal, is24, num, OPS, shown, solve, type Op, type Value } from "../../games/make24"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { GameBar, Status, useBest } from "./kit"

interface Card extends Value {
  id: number
}

const cardsFor = (hand: number[]): Card[] => hand.map((n, id) => ({ ...num(n), id }))
const KEY_OPS: Record<string, Op> = { "+": "+", "-": "-", "*": "×", x: "×", "/": "÷" }

export default function Make24() {
  const [hand, setHand] = useState(() => deal())
  /** Every position so far, the current one last. */
  const [steps, setSteps] = useState(() => [cardsFor(hand)])
  const [first, setFirst] = useState<number | null>(null)
  const [op, setOp] = useState<Op | null>(null)
  const [answer, setAnswer] = useState("")
  const [score, setScore] = useState(0)
  const [best, offer] = useBest("make-24")
  const root = useRef<HTMLDivElement>(null)
  const nextId = useRef(4)
  useAppFocus(root)

  // Joining or undoing can remove the focused button; put the keyboard back.
  useEffect(() => {
    if (steps.length > 1 && document.activeElement === document.body) root.current?.querySelector<HTMLElement>("[data-play]")?.focus({ preventScroll: true })
  }, [steps])

  const cards = steps[steps.length - 1]
  const finished = cards.length === 1
  const won = finished && is24(cards[0])

  function clear() {
    setFirst(null)
    setOp(null)
  }

  function fresh() {
    const next = deal()
    setHand(next)
    setSteps([cardsFor(next)])
    setAnswer("")
    clear()
  }

  function undo() {
    if (steps.length > 1 && !won) setSteps(steps.slice(0, -1))
    clear()
  }

  function pick(card: Card) {
    if (finished) return
    if (first === null || !op || first === card.id) return setFirst(first === card.id ? null : card.id)
    const a = cards.find((c) => c.id === first)!
    const made = combine(a, card, op)
    if (!made) {
      play("bad")
      setAnswer("You cannot divide by zero.")
      return clear()
    }
    const result = { ...made, id: nextId.current++ }
    // The result takes the first card's place.
    const next = cards.flatMap((c) => (c.id === a.id ? [result] : c.id === card.id ? [] : [c]))
    setSteps([...steps, next])
    setAnswer("")
    setFirst(next.length > 1 ? result.id : null)
    setOp(null)
    if (next.length > 1) return play("move")
    if (!is24(result)) return play("bad")
    play("win")
    setScore(score + 1)
    offer(score + 1)
  }

  const message =
    won ? `24! ${cards[0].text.replace(/^\((.*)\)$/, "$1")}`
    : finished ? `That makes ${shown(cards[0])}. Undo and try again.`
    : answer || (first === null ? "Pick a number." : op ? "Pick the second number." : "Pick an operation.")

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Run", score], ["Best run", best ?? 0]]}>
        <button type="button" className="btn" disabled={steps.length < 2 || won} onClick={undo}>Undo</button>
        <button
          type="button"
          className="btn"
          disabled={won}
          onClick={() => {
            // Looking ends the run.
            setAnswer(`One way: ${solve(hand.map(num))}`)
            setSteps([cardsFor(hand)])
            setScore(0)
            clear()
          }}
        >
          Show an answer
        </button>
        <button type="button" className={won ? "btn btn-primary" : "btn"} onClick={fresh}>{won ? "Next hand" : "New hand"}</button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field">
        <div
          className="g-24"
          role="group"
          aria-label="Make 24. Keys 1 to 4 pick numbers, plus, minus, star and slash pick operations, Backspace undoes."
          data-state={won ? "won" : "playing"}
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return
            const card = cards[Number(e.key) - 1]
            if (card) pick(card)
            else if (KEY_OPS[e.key]) setOp(KEY_OPS[e.key])
            else if (e.key === "Backspace") undo()
            else if (e.key.toLowerCase() === "n") fresh()
            else return
            e.preventDefault()
          }}
        >
          <div className="g-cards">
            {cards.map((c, i) => (
              <button key={i} type="button" className="g-card" data-play={i === 0 || undefined} aria-pressed={first === c.id} aria-label={`Number ${shown(c)}`} onClick={() => pick(c)}>
                {shown(c)}
              </button>
            ))}
          </div>
          <div className="g-ops" role="group" aria-label="Operations">
            {OPS.map((o) => (
              <button key={o} type="button" className="btn" aria-pressed={op === o} aria-label={{ "+": "Add", "-": "Subtract", "×": "Multiply", "÷": "Divide" }[o]} disabled={finished} onClick={() => setOp(o)}>
                {o}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
