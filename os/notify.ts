// Notifications from the OS and its apps. They last for the visit only; the
// tray lists them and shows each one briefly as it arrives.
import { useSyncExternalStore } from "react"
import { play } from "./sound"

export interface Notice {
  id: number
  title: string
  body: string
  /** A page the notice opens. */
  href?: string
  at: number
  read: boolean
}

const EMPTY: Notice[] = []
let all = EMPTY
let next = 1
const listeners = new Set<() => void>()

function publish(notices: Notice[]) {
  all = notices
  listeners.forEach((l) => l())
}

export function notify(title: string, body: string, href?: string) {
  publish([{ id: next++, title, body, href, at: Date.now(), read: false }, ...all].slice(0, 30))
  play("notify")
}

export const markRead = () => all.some((n) => !n.read) && publish(all.map((n) => ({ ...n, read: true })))
export const dismiss = (id: number) => publish(all.filter((n) => n.id !== id))
export const clearNotices = () => publish(EMPTY)

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => void listeners.delete(l)
}

export const useNotices = () => useSyncExternalStore(subscribe, () => all, () => EMPTY)
