// The file work of the updater on its own: what it leaves alone, the order it
// writes in, what it puts back, and what a kill can leave behind.
import { expect, test } from "@playwright/test"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { backUp, keeper, putBack, restore, setAside, writeRelease } from "../../../scripts/update/install.mjs"

let base = ""
let root = ""
test.beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "update-install-"))
  root = join(base, "site")
  mkdirSync(root)
})
test.afterEach(() => rmSync(base, { recursive: true, force: true }))

function write(path: string, content: string) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}
const read = (path: string) => readFileSync(join(root, path), "utf8")
/** Every *.update-new under root. */
const leftovers = () =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.name.endsWith(".update-new"))
    .map((entry) => entry.name)

test("protected paths are kept whatever their case, the gallery folder too", () => {
  const keep = keeper(root, join(root, "Photos"))
  for (const path of [".env", ".ENV", ".Env.local", "gallery/a.jpg", "GALLERY/a.jpg", ".UPDATE/state.json", "Node_Modules/x/index.js", ".NEXT/BUILD_ID", "photos/a.jpg", "PHOTOS/b/c.jpg"]) {
    expect(keep(path), path).toBe(true)
  }
  for (const path of ["app/page.tsx", "photosynth.txt", "scripts/update.mjs", "public/gallery.png"]) expect(keep(path), path).toBe(false)
  // A gallery outside the site folder protects nothing inside it.
  expect(keeper(root, join(base, "photos"))("photos/a.jpg")).toBe(false)
})

test("the updater's own files are written last, so a failure before them leaves the old updater whole", () => {
  const incoming = join(base, "incoming")
  for (const path of ["scripts/update/run.mjs", "app/a.txt", "zz/b.txt"]) write(join(incoming, path), `new ${path}`)
  write(join(root, "scripts/update/run.mjs"), "old updater")
  write(join(root, "scripts/update/gone.mjs"), "old module")
  // A folder where zz/b.txt goes makes its write fail.
  mkdirSync(join(root, "zz/b.txt"), { recursive: true })
  const newFiles = ["scripts/update/run.mjs", "app/a.txt", "zz/b.txt"]
  expect(() => writeRelease(root, incoming, ["scripts/update/run.mjs", "scripts/update/gone.mjs"], newFiles, keeper(root))).toThrow()
  expect(read("scripts/update/run.mjs")).toBe("old updater")
  expect(read("scripts/update/gone.mjs")).toBe("old module")
  expect(read("app/a.txt")).toBe("new app/a.txt")
  expect(leftovers()).toEqual([])
  rmSync(join(root, "zz"), { recursive: true })
  writeRelease(root, incoming, ["scripts/update/run.mjs", "scripts/update/gone.mjs"], newFiles, keeper(root))
  expect(read("scripts/update/run.mjs")).toBe("new scripts/update/run.mjs")
  expect(existsSync(join(root, "scripts/update/gone.mjs"))).toBe(false)
})

test("restore skips links in .update/previous and removes copies a kill left behind", () => {
  const keep = keeper(root)
  write(join(root, "app/page.txt"), "old page")
  write(join(base, "outside.txt"), "a file outside the site")
  const added = backUp(root, ["app/page.txt"], ["app/page.txt", "app/new.txt"], keep)
  expect(added).toEqual(["app/new.txt"])
  // What a kill between copy and rename leaves, one of them read-only, and the new release's files.
  write(join(root, "app/page.txt"), "new page")
  write(join(root, "app/new.txt"), "new file")
  write(join(root, "app/new.txt.update-new"), "half")
  write(join(root, "app/page.txt.update-new"), "half")
  chmodSync(join(root, "app/page.txt.update-new"), 0o444)
  // Something planted a link among the saved files.
  symlinkSync(join(base, "outside.txt"), join(root, ".update/previous/app/leak.txt"), "file")
  restore(root, added, keep)
  expect(read("app/page.txt")).toBe("old page")
  expect(existsSync(join(root, "app/new.txt"))).toBe(false)
  expect(existsSync(join(root, "app/leak.txt"))).toBe(false)
  expect(leftovers()).toEqual([])
})

test("node_modules and .next go aside for a build and come back after a failed one, even after a kill halfway", () => {
  write(join(root, "node_modules/a/index.js"), "old a")
  write(join(root, ".next/BUILD_ID"), "old")
  setAside(root)
  expect(existsSync(join(root, "node_modules"))).toBe(false)
  write(join(root, "node_modules/b/index.js"), "half an install")
  expect(putBack(root)).toBe(true)
  expect(read("node_modules/a/index.js")).toBe("old a")
  expect(existsSync(join(root, "node_modules/b"))).toBe(false)
  expect(read(".next/BUILD_ID")).toBe("old")
  // Run again, as after a kill in the middle: nothing is lost.
  expect(putBack(root)).toBe(false)
  expect(read("node_modules/a/index.js")).toBe("old a")
})
