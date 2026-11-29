// Which page of Settings is showing, so a menu elsewhere can open the right one.
import { useSyncExternalStore } from "react"
import { wm } from "./wm/store"

export const SECTIONS = [
  ["appearance", "Appearance"],
  ["desktop", "Desktop and taskbar"],
  ["power", "Motion and power"],
  ["sound", "Sound and notifications"],
  ["time", "Date and time"],
  ["keyboard", "Keyboard"],
  ["storage", "Storage"],
  ["about", "About"],
] as const

export type Section = (typeof SECTIONS)[number][0]

let current: Section = "appearance"
const listeners = new Set<() => void>()

export function showSection(section: Section) {
  current = section
  listeners.forEach((l) => l())
}

export function openSettings(section: Section) {
  showSection(section)
  wm.go("/settings")
}

export const useSection = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => void listeners.delete(l)
    },
    () => current,
    () => "appearance" as Section,
  )
