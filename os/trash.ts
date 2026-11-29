// Deleted notes and pictures wait here until the visitor restores them or
// empties the trash.
import { freeName, notes } from "./notes"
import { keepPicture, newId, pictures } from "./pictures"
import { list, saved } from "./saved"
import { STORAGE } from "./storage"

export interface Trashed {
  id: string
  kind: "note" | "picture"
  name: string
  data: string
  at: number
}

// Someone threw this away before the visitor arrived.
const LEFT_BEHIND: Trashed = {
  id: "left-behind",
  kind: "note",
  name: "do-not-open.txt",
  data: [
    "You opened it. Of course you did.",
    "",
    "Since you are the curious sort:",
    "  1. Old cheat codes still work on this desktop. Up, up, down, down...",
    "  2. In the terminal, try: ls -a",
    "  3. Typing a certain colour on the desktop does something.",
    "",
    "Now put this back where you found it.",
  ].join("\n"),
  at: 0,
}

export const trash = saved(STORAGE.trash, (raw): Trashed[] =>
  raw === null
    ? [LEFT_BEHIND]
    : list<Trashed>(raw, (t) => (t.kind === "note" || t.kind === "picture") && typeof t.id === "string" && typeof t.name === "string" && typeof t.data === "string"),
)

export function discard(kind: Trashed["kind"], name: string, data: string) {
  trash.set([{ id: newId(), kind, name, data, at: Date.now() }, ...trash.get()].slice(0, 40))
}

export const purge = (id: string) => trash.set(trash.get().filter((t) => t.id !== id))

export function deleteNote(name: string) {
  const { [name]: text, ...rest } = notes.get()
  if (text === undefined) return
  discard("note", name, text)
  notes.set(rest)
}

export function deletePicture(id: string) {
  const found = pictures.get().find((p) => p.id === id)
  if (!found) return
  discard("picture", found.name, found.data)
  pictures.set(pictures.get().filter((p) => p.id !== id))
}

/** Puts something back. Returns why it could not, or null. */
export function restore(id: string): string | null {
  const item = trash.get().find((t) => t.id === id)
  if (!item) return null
  if (item.kind === "note") {
    const all = notes.get()
    notes.set({ ...all, [freeName(all, item.name)]: item.data })
  } else {
    const problem = keepPicture(item.name, item.data)
    if (problem) return problem
  }
  purge(id)
  return null
}
