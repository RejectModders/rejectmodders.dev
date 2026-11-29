// The stopwatch and the countdown live here rather than in the Clock window,
// so they carry on when it is minimised or closed.
import { useSyncExternalStore } from "react"
import { notify } from "./notify"

interface State {
  watch: { since: number | null; banked: number; laps: number[] }
  timer: { ends: number | null; left: number }
}

const initial: State = { watch: { since: null, banked: 0, laps: [] }, timer: { ends: null, left: 0 } }
let state = initial
let alarm: number | undefined
const listeners = new Set<() => void>()

function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

export const useTimers = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => state,
    () => initial,
  )

export const watchTime = (watch: State["watch"], now = Date.now()) => watch.banked + (watch.since === null ? 0 : now - watch.since)

export function toggleWatch() {
  const { watch } = state
  set({ watch: watch.since === null ? { ...watch, since: Date.now() } : { ...watch, since: null, banked: watchTime(watch) } })
}
export const lap = () => set({ watch: { ...state.watch, laps: [watchTime(state.watch), ...state.watch.laps].slice(0, 50) } })
export const resetWatch = () => set({ watch: initial.watch })

export const timeLeft = (timer: State["timer"], now = Date.now()) => (timer.ends === null ? timer.left : Math.max(0, timer.ends - now))

export function startTimer(ms: number) {
  clearTimeout(alarm)
  set({ timer: { ends: Date.now() + ms, left: ms } })
  alarm = window.setTimeout(() => {
    set({ timer: initial.timer })
    notify("Timer finished", "Time is up.", "/clock")
  }, ms)
}

export function pauseTimer() {
  clearTimeout(alarm)
  set({ timer: { ends: null, left: timeLeft(state.timer) } })
}

export function resetTimer() {
  clearTimeout(alarm)
  set({ timer: initial.timer })
}
