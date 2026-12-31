// Deleted notes and pictures wait here until the visitor restores them or
// empties the trash.
import { freeName, notes } from "./notes"
import { keepPicture, newId, pictures } from "./pictures"
import { list, saved } from "./saved"
import { load, save, STORAGE } from "./storage"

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

const NO_ROOM = "The browser has no room left. Delete something from the Trash and try again."

/**
 * Moves one item from its record to the trash. Returns why it could not, with
 * everything as it was, or null.
 */
function discard<T>(from: { key: string; get(): T; set(next: T): boolean }, rest: T, item: Pick<Trashed, "kind" | "name" | "data">): string | null {
  const [before, thrown, stored] = [from.get(), trash.get(), load(from.key)]
  // Taken out first, so the move needs no room for a second copy. When even
  // that is not kept, storage is blocked and all of this lasts for the visit.
  const kept = from.set(rest)
  if (trash.set([{ id: newId(), ...item, at: Date.now() }, ...thrown].slice(0, 40)) || !kept) return null
  // Text too long to save was only on screen; what the browser held before it goes back.
  // It goes first, while its room is still free.
  if (!from.set(before)) save(from.key, stored)
  trash.set(thrown)
  return NO_ROOM
}

export const purge = (id: string) => trash.set(trash.get().filter((t) => t.id !== id))

export function deleteNote(name: string) {
  const { [name]: data, ...rest } = notes.get()
  return data === undefined ? null : discard(notes, rest, { kind: "note", name, data })
}

export function deletePicture(id: string) {
  const all = pictures.get()
  const found = all.find((p) => p.id === id)
  return found ? discard(pictures, all.filter((p) => p !== found), { kind: "picture", name: found.name, data: found.data }) : null
}

/** Puts something back. Returns why it could not, or null. */
export function restore(id: string): string | null {
  const thrown = trash.get()
  const item = thrown.find((t) => t.id === id)
  if (!item) return null
  // Taken out first, which frees more room than putting it back needs.
  const kept = purge(id)
  if (item.kind === "note") {
    const all = notes.get()
    if (notes.set({ ...all, [freeName(all, item.name)]: item.data }) || !kept) return null
    // Another note is too long to save, and it would keep this one from being saved too.
    // Back in the trash first, before the longer text can take its room.
    trash.set(thrown)
    notes.set(all)
    return NO_ROOM
  }
  const problem = keepPicture(item.name, item.data)
  if (problem) trash.set(thrown)
  return problem
}
