// Notes the visitor writes, kept only in this browser. The terminal shows
// them as ~/notes; anything else that edits notes reads the same record.
import { STORAGE } from "./storage"

export type Notes = Record<string, string>

/** Null until the visitor has changed something. */
export function readNotes(): Notes | null {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE.notes) ?? "null")
    if (!saved || typeof saved !== "object") return null
    return Object.fromEntries(Object.entries(saved).filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== "__proto__"))
  } catch {
    return null
  }
}

export function writeNotes(notes: Notes) {
  try {
    localStorage.setItem(STORAGE.notes, JSON.stringify(notes))
  } catch {
    // Storage can be full or blocked; the notes then last until the tab closes.
  }
}
