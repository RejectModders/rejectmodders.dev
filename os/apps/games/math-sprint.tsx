"use client"

import { useRef, useState } from "react"
import { question, SPRINT_SECONDS } from "../../games/sprint"
import { useAppFocus } from "../app-focus"
import { play } from "../../sound"
import { GameBar, Status, useAutoPause, useBest, useInterval } from "./kit"

const KEYS = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "Delete", "0", "Enter"]

export default function MathSprint() {
  const [left, setLeft] = useState(SPRINT_SECONDS)
  const [running, setRunning] = useState(false)
  const [asked, setAsked] = useState(() => question(0))
  const [typed, setTyped] = useState("")
  const [score, setScore] = useState(0)
  const [note, setNote] = useState("")
  const [best, offer] = useBest("math-sprint")
  const root = useRef<HTMLDivElement>(null)
  const pad = useRef<HTMLDivElement>(null)
  const started = left < SPRINT_SECONDS
  const over = left === 0
  useAppFocus(root)
  const away = useAutoPause(() => setRunning(false))

  useInterval(() => {
    setLeft((s) => s - 1)
    if (left > 1) return
    setRunning(false)
    offer(score)
    play("win")
  }, running && !over ? 1000 : null)

  function go() {
    if (over) {
      setLeft(SPRINT_SECONDS)
      setScore(0)
      setAsked(question(0))
    }
    setTyped("")
    setNote("")
    setRunning(true)
    pad.current?.focus({ preventScroll: true })
  }

  function next(solved: number, said: string) {
    setAsked(question(solved))
    setTyped("")
    setNote(said)
  }

  function key(k: string) {
    if (!running) return
    if (k === "Delete" || k === "Backspace") return setTyped((t) => t.slice(0, -1))
    if (k === "Enter") {
      // A right answer is taken as soon as it is typed, so Enter gives up on this one.
      if (!typed) return
      play("bad")
      return next(score, `It was ${asked.answer}.`)
    }
    if (!/^\d$/.test(k)) return
    const value = (typed + k).slice(0, 5)
    if (Number(value) !== asked.answer) return setTyped(value)
    play("good")
    setScore(score + 1)
    next(score + 1, "Right.")
  }

  const message = over ? `Time. You solved ${score}.` : running ? note || "Type the answer." : started ? "Paused." : `${SPRINT_SECONDS} seconds. How many can you solve?`

  return (
    <div ref={root} className="g">
      <GameBar stats={[["Solved", score], ["Seconds", left], ["Best", best ?? 0]]}>
        <button type="button" className="btn btn-primary" disabled={running} onClick={go}>
          {over ? "Play again" : started ? "Resume" : "Start"}
        </button>
      </GameBar>
      <Status>{message}</Status>
      <div className="g-field" {...away}>
        <div
          ref={pad}
          className="g-sprint"
          role="group"
          tabIndex={0}
          data-play
          data-state={running ? "running" : over ? "over" : "paused"}
          aria-label="Math Sprint. Type digits to answer, Backspace deletes, Enter skips."
          onKeyDown={(e) => {
            if (e.altKey || e.ctrlKey || e.metaKey) return
            // Enter on a focused button belongs to that button.
            if (e.key === "Enter" && e.target !== e.currentTarget) return
            if (e.key === "Enter" && !running) go()
            else if (/^\d$/.test(e.key) || e.key === "Backspace" || e.key === "Delete" || e.key === "Enter") key(e.key)
            else return
            e.preventDefault()
          }}
        >
          <p className="g-question" aria-live="polite">{running ? `${asked.text} =` : "Ready"}</p>
          <p className="g-answer"><span className="sr-only">Your answer: </span>{typed || " "}</p>
          <div className="g-keypad">
            {KEYS.map((k) => (
              <button key={k} type="button" className="btn" disabled={!running} onClick={() => key(k)}>
                {k === "Enter" ? "Skip" : k}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
