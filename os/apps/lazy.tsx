"use client"

// Every interactive app and game, each in its own chunk that is fetched the
// first time its window is drawn. Add an app here and render <Lazy app="..." />.
import dynamic from "next/dynamic"
import type { ComponentType, ReactNode } from "react"
import { useOs } from "../wm/store"
import "./apps.css"
import "./utilities.css"

const loading = () => <p className="app-loading" role="status">Loading</p>
/** What a page may hand its app. */
interface AppProps {
  version?: string
}
const app = (load: () => Promise<{ default: ComponentType<AppProps> }>) => dynamic(load, { ssr: false, loading })

const APPS = {
  calculator: app(() => import("./calculator")),
  settings: app(() => import("./settings")),
  notes: app(() => import("./notes")),
  paint: app(() => import("./paint")),
  pictures: app(() => import("./pictures")),
  clock: app(() => import("./clock")),
  tasks: app(() => import("./tasks")),
  trash: app(() => import("./trash")),
  minesweeper: app(() => import("./games/minesweeper")),
  snake: app(() => import("./games/snake")),
  "tic-tac-toe": app(() => import("./games/tic-tac-toe")),
  "2048": app(() => import("./games/2048")),
  pong: app(() => import("./games/pong")),
  "memory-match": app(() => import("./games/memory-match")),
  "simon-says": app(() => import("./games/simon-says")),
  "math-sprint": app(() => import("./games/math-sprint")),
  sudoku: app(() => import("./games/sudoku")),
  fifteen: app(() => import("./games/fifteen")),
  "lights-out": app(() => import("./games/lights-out")),
  "make-24": app(() => import("./games/make-24")),
}

export type LazyApp = keyof typeof APPS

/** The app, with its server rendered stand in until the shell is live. */
export function Lazy({ name, children, ...props }: AppProps & { name: LazyApp; children?: ReactNode }) {
  // Apps run only in the live shell: before that the server rendered page shows.
  const ready = useOs((s) => s.ready)
  const App = APPS[name]
  return (
    <div
      className="app-stage"
      tabIndex={-1}
      data-autofocus
      onFocus={(e) => {
        // The window manager focuses the stage; the app knows where it really goes.
        if (e.target === e.currentTarget) e.currentTarget.querySelector<HTMLElement>("[data-play]")?.focus({ preventScroll: true })
      }}
    >
      {ready ? <App {...props} /> : children}
    </div>
  )
}
