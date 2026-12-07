// The file work of the updater on its own: what it leaves alone, the order it
// writes in, what it puts back, and what a kill can leave behind.
import { expect, test } from "@playwright/test"
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { backUp, hideValues, keeper, npm, plainPath, putBack, restore, setAside, writeRelease } from "../../../scripts/update/install.mjs"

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

test("paths Windows would read as another file (short names, a trailing dot or space) are refused before anything changes", () => {
  write(join(root, ".env"), "SECRET=kept")
  write(join(root, ".update/state.json"), "{}")
  for (const path of ["ENV~1", "ENV~1.LOC", "UPDATE~1/x", "NODE_M~1/x", "NEXT~1/x", "app./x", "app /x", "page.txt.", "page.txt "]) {
    expect(plainPath(path), path).toBe(false)
    expect(() => backUp(root, ["app/page.txt"], [path], keeper(root)), path).toThrow("is not a plain path")
  }
  expect(plainPath("notes~draft.txt")).toBe(true)
  expect(read(".env")).toBe("SECRET=kept")
  expect(read(".update/state.json")).toBe("{}")
  expect(readdirSync(root).toSorted()).toEqual([".env", ".update"])
})

test("restore refuses a .update/previous that is a link, and copies nothing from where it points", () => {
  write(join(base, "outside/app/from-outside.txt"), "from outside")
  mkdirSync(join(root, ".update"))
  symlinkSync(join(base, "outside"), join(root, ".update/previous"), "junction")
  // A file the new release added, which going back would remove: refused before anything changes, it stays.
  write(join(root, "lib/added.txt"), "added by the new release")
  expect(() => restore(root, ["lib/added.txt"], keeper(root))).toThrow(".update/previous is not a plain folder")
  expect(read("lib/added.txt")).toBe("added by the new release")
  expect(existsSync(join(root, "app"))).toBe(false)
})

test("secrets are hidden in npm's output before it is cut, the longest first, and short values are left", async () => {
  // A key of 30 lines printed near the end, so the 15 lines kept start inside it.
  // The header and footer are built in pieces so a secret scanner does not mistake this made up key for a real one.
  const header = ["-----BEGIN", "PRIVATE KEY-----"].join(" ")
  const footer = ["-----END", "PRIVATE KEY-----"].join(" ")
  const key = [header, ...Array.from({ length: 30 }, (_, index) => `key-line-${index}`), footer].join("\n")
  const long = "outer-secret-value-with-inner-token-inside"
  write(join(root, "package.json"), JSON.stringify({ name: "x", version: "1.0.0", scripts: { fail: "node print.mjs" } }))
  write(join(root, "print.mjs"), `console.log(${JSON.stringify(["short1", key, long].join("\n"))}); process.exit(1)\n`)
  // The value inside the longer one comes first, as the environment may list them.
  const env = { ...process.env, INNER_TOKEN: "inner-token", OUTER_SECRET: long, PANEL_PRIVATE_KEY: key, SHORT_PASSWORD: "short1" }
  const error: Error = await npm(["run", "fail"], { cwd: root, env, minutes: 2 }).then(() => new Error("npm passed"), (problem: Error) => problem)
  expect(error.message).toContain("npm run failed")
  expect(error.message).toContain("[hidden]")
  for (const part of ["key-line-", "END PRIVATE KEY", "outer-secret", "-inside"]) expect(error.message).not.toContain(part)
  // Too short to hide without hiding ordinary words too, as docs/deployment.md says.
  expect(hideValues("short1 and more", ["short1"])).toBe("short1 and more")
  expect(hideValues("a outer-secret-value-with-inner-token-inside b", ["inner-token", long])).toBe("a [hidden] b")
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

test("a secret from .env that the environment never had is hidden when a cut would leave its end", async () => {
  const secret = "dotenv-only-secret-" + "x".repeat(40)
  write(join(root, "package.json"), JSON.stringify({ name: "x", version: "1.0.0", scripts: { fail: "node print.mjs" } }))
  // The secret starts just inside the window npm keeps, so the part that remains after the cut is its end.
  write(join(root, "print.mjs"), `console.log(${JSON.stringify("a".repeat(3000 - 20) + secret + "z".repeat(10))}); process.exit(1)
`)
  const error: Error = await npm(["run", "fail"], { cwd: root, env: { ...process.env }, minutes: 2, hide: [secret] }).then(() => new Error("npm passed"), (problem: Error) => problem)
  expect(error.message).toContain("npm run failed")
  expect(error.message).not.toContain("x".repeat(10))
})
