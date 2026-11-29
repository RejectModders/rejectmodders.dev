// Notes the visitor writes, kept only in this browser. The terminal shows
// them as ~/notes and the Notes app edits the same record.
import { WELCOME_NOTES } from "./notes-welcome"
import { saved } from "./saved"
import { STORAGE } from "./storage"

export type Notes = Record<string, string>

/** The terminal's limit on a file, which the Notes app keeps to as well. */
export const NOTE_LIMIT = 200_000

export const notes = saved(STORAGE.notes, (raw): Notes => {
  if (!raw || typeof raw !== "object") return WELCOME_NOTES
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === "string" && e[0] !== "__proto__"))
})

/** The wanted name, or the same with a number when it is taken: todo-2.txt. */
export function freeName(taken: Notes, wanted: string) {
  const dot = wanted.lastIndexOf(".")
  const [stem, end] = dot > 0 ? [wanted.slice(0, dot), wanted.slice(dot)] : [wanted, ""]
  let name = wanted
  for (let n = 2; Object.hasOwn(taken, name); n++) name = `${stem}-${n}${end}`
  return name
}

/** Why a name cannot be a file in ~/notes, or null when it can. */
export function nameProblem(name: string) {
  if (!name) return "Give the note a name."
  if (name.length > 60) return "That name is too long."
  if (name.includes("/") || name === "." || name === ".." || name === "__proto__") return "That name cannot be used."
  return null
}
