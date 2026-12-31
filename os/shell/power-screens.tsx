"use client"

// Lock, sleep, shut down and the playful panic. Each is a native modal
// dialog that any visitor can leave: no passwords, nothing to get stuck in.
import { useEffect, useRef, useState, type ReactNode } from "react"
import { Icon, Mark } from "../icons"
import { prefersReducedMotion, usePrefs } from "../prefs"
import { formatTime, longDate } from "../time"
import { useOs, wm } from "../wm/store"

function Screen({ label, className, onLeave, children }: { label: string; className: string; onLeave: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    if (!el.open) el.showModal()
    el.querySelector<HTMLElement>("[data-play]")?.focus()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`power ${className}`}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onLeave()
      }}
      // Browsers close a dialog on a second Escape whatever we say.
      onClose={onLeave}
    >
      {children}
    </dialog>
  )
}

function useTime() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return now
}

const on = () => wm.setPower("on")

function Lock() {
  const now = useTime()
  const { clock } = usePrefs()
  return (
    <Screen label="Lock screen" className="lock" onLeave={on}>
      <div className="lock-time">
        <p className="lock-clock">{formatTime(now, clock)}</p>
        <p>{longDate(now)}</p>
      </div>
      <div className="lock-user">
        {/* eslint-disable-next-line @next/next/no-img-element -- a small local picture */}
        <img src="/avatar.png" alt="" width={72} height={72} />
        <p>Locked. There is no password.</p>
        <button type="button" className="btn btn-primary" data-play onClick={on}>Enter</button>
      </div>
      <div className="row lock-power">
        <button type="button" className="btn" onClick={() => wm.setPower("asleep")}><Icon name="moon" size={16} /> Sleep</button>
        <button type="button" className="btn" onClick={() => wm.setPower("restart")}><Icon name="reload" size={16} /> Restart</button>
        <button type="button" className="btn" onClick={() => wm.setPower("off")}><Icon name="power" size={16} /> Shut down</button>
      </div>
    </Screen>
  )
}

/** The screensaver. A key, a click, a tap or moving the mouse wakes to the lock screen. */
function Sleep() {
  const now = useTime()
  const { clock } = usePrefs()
  const wake = () => wm.setPower("locked")
  const from = useRef<[number, number] | null>(null)
  return (
    <Screen label="Asleep" className="saver" onLeave={wake}>
      <button
        type="button"
        className="saver-surface"
        data-play
        onClick={wake}
        onKeyDown={(e) => {
          e.preventDefault()
          wake()
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse") return
          from.current ??= [e.clientX, e.clientY]
          // A nudge of the desk should not wake it.
          if (Math.hypot(e.clientX - from.current[0], e.clientY - from.current[1]) > 60) wake()
        }}
      >
        <span className="saver-drift">
          <span className="saver-bounce">
            <Mark size={72} />
            <span className="saver-clock">{formatTime(now, clock)}</span>
          </span>
        </span>
        <span className="saver-hint">Press any key or click to wake RejectOS</span>
      </button>
    </Screen>
  )
}

const HALTING = ["closing windows", "saving the layout", "stopping rmwm", "unmounting /home/liam", "power off"]

function Off() {
  const [step, setStep] = useState(() => (prefersReducedMotion() ? HALTING.length + 1 : 1))
  const dead = step > HALTING.length
  const button = useRef<HTMLButtonElement>(null)
  const start = () => wm.setPower("restart")

  useEffect(() => {
    // A machine that is off plays no music.
    wm.close("/music")
  }, [])
  useEffect(() => {
    if (dead) return button.current?.focus()
    const id = setTimeout(() => setStep((s) => s + 1), 280)
    return () => clearTimeout(id)
  }, [step, dead])

  return (
    <Screen label={dead ? "Powered off" : "Shutting down"} className="off" onLeave={start}>
      {dead ? (
        <>
          <button ref={button} type="button" className="power-on" onClick={start}>
            <Icon name="power" size={40} />
            <span>Power on</span>
          </button>
          <p className="muted">RejectOS is off.</p>
        </>
      ) : (
        <>
          <pre>{HALTING.slice(0, step).join("\n")}</pre>
          <button type="button" className="btn" data-play onClick={() => setStep(HALTING.length + 1)}>Skip</button>
        </>
      )}
    </Screen>
  )
}

const PANIC = `[    0.000001] Kernel panic - not syncing: too much curiosity
[    0.000002] CPU: 0 PID: 1337 Comm: visitor Not tainted, just nosy
[    0.000003] Call Trace:
[    0.000004]  poke_around+0x42/0x42
[    0.000005]  read_the_hidden_files+0x7/0x10
[    0.000006]  press_the_big_red_button+0xff/0xff
[    0.000007] ---[ end Kernel panic - the kettle was never plugged in ]---`

function Panic() {
  return (
    <Screen label="A pretend kernel panic" className="panic" onLeave={on}>
      <p className="panic-joke">This is a joke. RejectOS is fine, and so is your computer. Nothing was changed.</p>
      <pre>{PANIC}</pre>
      <div className="row">
        <button type="button" className="btn" data-play onClick={on}>Back to the desktop</button>
        <button type="button" className="btn" onClick={() => wm.setPower("restart")}>Restart anyway</button>
      </div>
    </Screen>
  )
}

export default function PowerScreens() {
  const power = useOs((s) => s.power)
  // Kept here, not by each screen: waking goes from one screen to the next.
  const [before] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => () => {
    if (before?.isConnected) requestAnimationFrame(() => before.focus())
  }, [before])
  const Show = { locked: Lock, asleep: Sleep, off: Off, panic: Panic, on: null, restart: null }[power]
  return Show ? <Show /> : null
}
