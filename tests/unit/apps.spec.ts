import { expect, test } from "@playwright/test"
import { evaluate, format } from "../../os/calc"
import { floodFill } from "../../os/flood-fill"
import { freeName, nameProblem, notes } from "../../os/notes"
import { isPng } from "../../os/pictures"
import { saved } from "../../os/saved"
import { addMonths, elapsed, monthGrid } from "../../os/time"
import { deleteNote, restore, trash } from "../../os/trash"

test("the calculator follows precedence, brackets and percent, and never runs code", () => {
  const show = (sum: string) => {
    const value = evaluate(sum)
    return value === null ? null : format(value)
  }
  expect(show("2+3×4")).toBe("14")
  expect(show("12×(3+4)")).toBe("84")
  expect(show("(2+3")).toBe("5")
  expect(show("0.1+0.2")).toBe("0.3")
  expect(show("-5--2")).toBe("-3")
  expect(show("200×15%")).toBe("30")
  expect(show("7÷2")).toBe("3.5")
  expect(show("1234567890123+1")).toBe("1234567890124")
  for (const bad of ["", "1÷0", "2+", "1.2.3", "(1+2)3", "alert(1)", "process.exit()", "(".repeat(500)]) expect(show(bad), bad).toBeNull()
})

test("calendar months, month steps and stopwatch times", () => {
  const november = monthGrid(2026, 10)
  expect(november).toHaveLength(42)
  expect([november[0].getDay(), november[0].getDate()]).toEqual([0, 1])
  expect(monthGrid(2027, 0)[0].getDate()).toBe(27)
  expect(addMonths(new Date(2027, 0, 31), 1).getDate()).toBe(28)
  expect(addMonths(new Date(2026, 11, 15), 1).getFullYear()).toBe(2027)
  expect(elapsed(0, true)).toBe("00:00.0")
  expect(elapsed(3_723_450, true)).toBe("1:02:03.4")
})

test("the paint bucket stops at a line", () => {
  // Five pixels in a row: white, white, black, white, white.
  const pixels = new Uint8ClampedArray([255, 255, 255, 255, 250, 250, 250, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255])
  floodFill(pixels, 5, 1, 0, 0, [200, 0, 0])
  expect([0, 1, 2, 3, 4].map((i) => pixels[i * 4])).toEqual([200, 200, 0, 255, 255])
})

test("note names are kept apart and kept safe", () => {
  expect(freeName({ "a.txt": "" }, "a.txt")).toBe("a-2.txt")
  expect(freeName({ a: "", "a-2": "" }, "a")).toBe("a-3")
  for (const bad of ["", "a/b", "..", "__proto__", "x".repeat(61)]) expect(nameProblem(bad), bad).toBeTruthy()
  expect(nameProblem("shopping list.txt")).toBeNull()
})

test("a deleted note waits in the trash and comes back", () => {
  expect(trash.get().map((t) => t.name)).toEqual(["do-not-open.txt"])
  notes.set({ "a.txt": "one" })
  deleteNote("a.txt")
  deleteNote("missing")
  expect(notes.get()).toEqual({})
  expect(trash.get()).toHaveLength(2)
  notes.set({ "a.txt": "newer" })
  expect(restore(trash.get()[0].id)).toBeNull()
  expect(notes.get()).toEqual({ "a.txt": "newer", "a-2.txt": "one" })
  expect(trash.get()).toHaveLength(1)
})

test("a browser with no room left loses nothing on the way to or from the trash", () => {
  const kept = new Map<string, string>()
  const used = () => [...kept.values()].reduce((sum, v) => sum + v.length, 0)
  let room = Infinity
  const store = {
    getItem: (k: string) => kept.get(k) ?? null,
    removeItem: (k: string) => void kept.delete(k),
    setItem(k: string, v: string) {
      if (used() - (kept.get(k)?.length ?? 0) + v.length > room) throw new Error("QuotaExceededError")
      kept.set(k, v)
    },
  }
  Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true })
  try {
    const long = "x".repeat(5000)
    notes.set({ "long.txt": long })
    trash.set([])
    room = used() + 10
    expect(deleteNote("long.txt")).toMatch(/no room/)
    expect(notes.get()).toEqual({ "long.txt": long })
    expect(trash.get()).toEqual([])
    expect(JSON.parse(kept.get(notes.key)!)).toEqual({ "long.txt": long })

    // Room for the move, but not for a second copy.
    room = used() + 200
    expect(deleteNote("long.txt")).toBeNull()
    expect(JSON.parse(kept.get(trash.key)!)[0].data).toBe(long)
    expect(restore(trash.get()[0].id)).toBeNull()
    expect(JSON.parse(kept.get(notes.key)!)).toEqual({ "long.txt": long })
    expect(trash.get()).toEqual([])

    // Typed past the limit: the longer text is only on screen, and what was saved stays saved.
    notes.set({ "long.txt": long, "b.txt": "b" })
    trash.set([])
    deleteNote("b.txt")
    room = used() + 10
    expect(notes.set({ "long.txt": `${long}${"y".repeat(500)}` })).toBe(false)
    expect(restore(trash.get()[0].id)).toMatch(/no room/)
    expect(trash.get().map((t) => t.name)).toEqual(["b.txt"])
    expect(deleteNote("long.txt")).toMatch(/no room/)
    expect(notes.get()["long.txt"]).toHaveLength(5500)
    expect(JSON.parse(kept.get(notes.key)!)).toEqual({ "long.txt": long })
    expect(JSON.parse(kept.get(trash.key)!)).toHaveLength(1)

    // A large note that cannot come back stays in the trash, though the longer text would fit in its place.
    room = Infinity
    notes.set({ "a.txt": "a", "big.txt": long })
    trash.set([])
    deleteNote("big.txt")
    room = used() + 10
    expect(notes.set({ "a.txt": "a".repeat(500) })).toBe(false)
    expect(restore(trash.get()[0].id)).toMatch(/no room/)
    expect(JSON.parse(kept.get(trash.key)!)[0].data).toBe(long)

    // The trash's own first note takes no room from a note that has to go back.
    room = Infinity
    trash.set([{ id: "first", kind: "note", name: "first.txt", data: "f".repeat(300), at: 0 }])
    notes.set({ "a.txt": "a" })
    kept.delete(trash.key)
    room = used() + 10
    expect(deleteNote("a.txt")).toMatch(/no room/)
    expect(JSON.parse(kept.get(notes.key)!)).toEqual({ "a.txt": "a" })
  } finally {
    Reflect.deleteProperty(globalThis, "localStorage")
  }
})

test("another tab's change is taken over, except where it would lose work that did not fit", () => {
  const page = new EventTarget()
  let stored: string | null = null
  let full = false
  const store = { getItem: () => stored, setItem: (_: string, v: string) => { if (full) throw new Error("QuotaExceededError"); stored = v }, removeItem: () => (stored = null) }
  Object.defineProperty(globalThis, "window", { value: page, configurable: true })
  Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true })
  try {
    const record = saved("test", (raw) => (typeof raw === "string" ? raw : "empty"))
    const elsewhere = (value: string | null) => {
      stored = value === null ? null : JSON.stringify(value)
      page.dispatchEvent(Object.assign(new Event("storage"), { key: "test", newValue: stored }))
    }
    record.set("mine")
    elsewhere("theirs")
    expect(record.get()).toBe("theirs")
    full = true
    expect(record.set("does not fit")).toBe(false)
    elsewhere("shorter")
    expect(record.get()).toBe("does not fit")
    elsewhere(null)
    expect(record.get()).toBe("empty")
    elsewhere("theirs again")
    expect(record.get()).toBe("theirs again")
  } finally {
    for (const name of ["window", "localStorage"]) Reflect.deleteProperty(globalThis, name)
  }
})

test("only PNG data is accepted as a picture", () => {
  expect(isPng("data:image/png;base64,iVBORw0KGgo=")).toBe(true)
  for (const bad of ["https://example.com/a.png", "data:image/svg+xml;base64,PHN2Zz4=", 'data:image/png;base64,x");background:url(//a', null]) expect(isPng(bad)).toBe(false)
})
