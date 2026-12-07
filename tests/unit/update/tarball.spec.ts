import { expect, test } from "@playwright/test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Readable } from "node:stream"
import { gzipSync } from "node:zlib"
import { tarLimits, unpackTarball } from "../../../scripts/update/tarball.mjs"
import { tarEntry, type Entry } from "./helpers"

const top = "owner-site-0123abc"
const start: Entry[] = [{ name: `${top}/`, type: "5" }, { name: `${top}/package.json`, content: "{}" }]
const archive = (entries: Entry[]) => gzipSync(Buffer.concat([...entries.map(tarEntry), Buffer.alloc(1024)]))

let base = ""
let dest = ""
test.beforeEach(() => {
  base = mkdtempSync(join(tmpdir(), "update-tarball-"))
  dest = join(base, "release")
  mkdirSync(dest)
})
test.afterEach(() => rmSync(base, { recursive: true, force: true }))

const unpack = (bytes: Buffer, limits = tarLimits) => unpackTarball(Readable.from([bytes]), dest, limits)

/** Unpacks entries that must be refused, and checks nothing landed outside the release folder. */
async function refused(entries: Entry[]) {
  const error = await unpack(archive(entries)).then(() => null, (problem: Error) => problem)
  expect(error, JSON.stringify(entries.map((entry) => entry.name))).toBeInstanceOf(Error)
  expect(readdirSync(base)).toEqual(["release"])
  expect(existsSync(join(base, "outside.txt"))).toBe(false)
  return error!.message
}

test("unpacks plain files with the top folder dropped, and says which are executable", async () => {
  const executable = await unpack(
    archive([...start, { name: `${top}/app/page.tsx`, content: "export default 1\n" }, { name: `${top}/bin/run.sh`, content: "#!/bin/sh\n", mode: 0o775 }]),
  )
  expect(readFileSync(join(dest, "app", "page.tsx"), "utf8")).toBe("export default 1\n")
  expect(existsSync(join(dest, top))).toBe(false)
  expect(Object.fromEntries(executable)).toEqual({ "package.json": false, "app/page.tsx": false, "bin/run.sh": true })
})

test("a path with a way out, or an absolute one, is refused", async () => {
  for (const name of [`${top}/../../outside.txt`, `${top}/a/../../outside.txt`, "../outside.txt", "/etc/outside.txt", "C:/outside.txt", `${top}/a\\..\\..\\outside.txt`]) {
    expect(await refused([...start, { name, content: "x" }])).toContain("not a plain path inside the release")
  }
})

test("names Windows would read as another file (short names, a trailing dot or space) are refused on every system", async () => {
  for (const name of ["ENV~1", "ENV~1.LOC", "UPDATE~1/x", "NODE_M~1/x", "NEXT~1/x", "app./x", "app /x", "page.txt.", "page.txt "]) {
    expect(await refused([...start, { name: `${top}/${name}`, content: "x" }])).toContain("not a plain path inside the release")
  }
  // A tilde with no digit after it is an ordinary name.
  await unpack(archive([...start, { name: `${top}/notes~draft.txt`, content: "x" }]))
  expect(readFileSync(join(dest, "notes~draft.txt"), "utf8")).toBe("x")
})

test("links, devices and pipes are refused", async () => {
  expect(await refused([...start, { name: `${top}/node_modules`, type: "2", linkname: "/home/container" }])).toContain("a symbolic link")
  expect(await refused([...start, { name: `${top}/lock`, type: "1", linkname: "../../outside.txt" }])).toContain("a hard link")
  expect(await refused([...start, { name: `${top}/disk`, type: "4" }])).toContain("a device")
  expect(await refused([...start, { name: `${top}/pipe`, type: "6" }])).toContain("a named pipe")
})

test("anything over the limits is refused", async () => {
  expect(tarLimits).toMatchObject({ downloadBytes: 30 * 1024 * 1024, unpackedBytes: 150 * 1024 * 1024, entries: 3000 })
  const folder = { name: `${top}/`, type: "5" }
  await expect(unpack(archive([folder, { name: `${top}/big`, content: "x".repeat(11) }]), { ...tarLimits, fileBytes: 10 })).rejects.toThrow(/which is larger than/)
  await expect(unpack(archive([folder, { name: `${top}/a`, content: "1234567890" }, { name: `${top}/b`, content: "123456" }]), { ...tarLimits, unpackedBytes: 15 })).rejects.toThrow(
    /unpacks to more than/,
  )
  await expect(unpack(archive([folder, ...["a", "b", "c", "d"].map((name) => ({ name: `${top}/${name}` }))]), { ...tarLimits, entries: 4 })).rejects.toThrow(/more than 4 files/)
  const noise = gzipSync(Buffer.from(Array.from({ length: 50_000 }, (_, index) => (index * 7919) % 251)), { level: 0 })
  await expect(unpack(noise, { ...tarLimits, downloadBytes: 10_000 })).rejects.toThrow(/The download is larger than/)
})

test("a damaged archive or something else entirely is refused", async () => {
  await expect(unpack(Buffer.from("<html>Not Found</html>"))).rejects.toThrow("incorrect header check")
  const good = archive(start)
  await expect(unpack(good.subarray(0, good.length - 20))).rejects.toThrow(/unexpected end of file|ended before its archive did/)
  expect(await refused([{ name: "package.json", content: "{}" }])).toContain("a file in place of the release's top folder")
  expect(await refused([...start, { name: "another-top/x.js", content: "x" }])).toContain("outside the release's one top folder")
})
