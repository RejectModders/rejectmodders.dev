import { expect, test } from "@playwright/test"
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { playlist } from "../../content/music"
import { profile } from "../../content/profile"
import { recentAttempts, recordAttempt } from "../../lib/admin/auth"
import { blocks, cleanBody, readPosts, savePosts, summary } from "../../lib/gallery/posts"
import { httpsUrl, playlistId, readSettings, saveSettings, validSettings, view } from "../../lib/gallery/settings"
import { applyEdit, newId, type GalleryIndex } from "../../lib/gallery/store"
import { coverOf } from "../../lib/gallery/urls"

const temp = () => mkdtempSync(join(tmpdir(), "rejectos-unit-"))
const ID = "37i9dQZF1DXcBWIGoYBM5M"

test("with nothing saved, every public value is what content/ says", () => {
  const s = view()
  expect(s).toEqual({ open: true, label: profile.status.label, line: "", now: profile.now, announcement: null, playlist })
})

test("only open.spotify.com playlist addresses are accepted, and only the id is kept", () => {
  expect(playlistId(`https://open.spotify.com/playlist/${ID}`)).toBe(ID)
  expect(playlistId(`https://open.spotify.com/playlist/${ID}?si=abc123&utm_source=x`)).toBe(ID)
  expect(playlistId(`https://open.spotify.com/intl-de/playlist/${ID}`)).toBe(ID)
  for (const bad of [
    `http://open.spotify.com/playlist/${ID}`,
    `https://open.spotify.com.evil.example/playlist/${ID}`,
    `https://evil.example/open.spotify.com/playlist/${ID}`,
    `https://open.spotify.com/album/${ID}`,
    `https://open.spotify.com/playlist/${ID}/../../embed`,
    `https://open.spotify.com/playlist/short`,
    `https://user:pw@open.spotify.com/playlist/${ID}x`,
    `spotify:playlist:${ID}`,
    "javascript:alert(1)",
    42,
  ]) expect(() => playlistId(bad), String(bad)).toThrow()
})

test("announcement links are https only, without credentials", () => {
  expect(httpsUrl("")).toBe("")
  expect(httpsUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1")
  for (const bad of ["http://example.com", "javascript:alert(1)", "data:text/html,x", "https://user:pw@example.com", "https://localhost", `https://example.com/${"a".repeat(600)}`, "//example.com"]) {
    expect(() => httpsUrl(bad), bad).toThrow()
  }
})

test("a hand edited settings file can only carry checked values", async () => {
  expect(
    validSettings({
      status: { open: "yes", line: "x" },
      now: ["ok", "\u202eflipped\u0007"],
      announcement: { on: true, text: "Hi", href: "javascript:alert(1)" },
      playlist: { id: "../../etc", name: "Bad" },
      extra: "<script>",
    }),
  ).toEqual({ now: ["ok", "flipped"] })
  expect(validSettings({ now: Array(9).fill("x") })).toEqual({})
  expect(validSettings({ status: { open: false, line: "a".repeat(121) } })).toEqual({})
  const dir = temp()
  writeFileSync(join(dir, "settings.json"), "{ not json")
  expect(await readSettings(dir)).toEqual({})
  writeFileSync(join(dir, "settings.json"), JSON.stringify({ now: ["x".repeat(70_000)] }))
  expect(await readSettings(dir)).toEqual({})
})

test("saving checks the input, keeps other fields and leaves the file alone when refused", async () => {
  const dir = temp()
  await saveSettings(dir, { op: "playlist", url: `https://open.spotify.com/playlist/${ID}?si=tracking`, name: "  Late   Nights " })
  await saveSettings(dir, { op: "status", open: false, line: "Back in January", now: ["One", "", "Two"] })
  const before = readFileSync(join(dir, "settings.json"), "utf8")
  expect(before).not.toContain("si=")
  await expect(saveSettings(dir, { op: "announcement", on: true, text: "", href: "" })).rejects.toThrow("Message is empty")
  await expect(saveSettings(dir, { op: "status", open: true, line: "", now: [] })).rejects.toThrow()
  await expect(saveSettings(dir, { op: "nope" } as never)).rejects.toThrow("Unknown change")
  expect(readFileSync(join(dir, "settings.json"), "utf8")).toBe(before)
  const s = view(await readSettings(dir))
  expect(s).toMatchObject({ open: false, line: "Back in January", now: ["One", "Two"], playlist: { name: "Late Nights", embed: `https://open.spotify.com/embed/playlist/${ID}` } })
  expect(s.label).not.toBe(profile.status.label)
})

test("posts: plain text with limits, drafts by default, published date kept, hand edits checked", async () => {
  expect(cleanBody("a\r\n\r\n\r\n\r\nb \u0000\u202e")).toBe("a\n\nb")
  expect(() => cleanBody("   ")).toThrow()
  expect(() => cleanBody("x".repeat(20_001))).toThrow()
  expect(summary("# Head\n\nSee [the docs](https://example.com) now.")).toBe("See the docs now.")
  const dir = temp()
  const [post] = await savePosts(dir, { op: "create-post", title: "Hello World", body: "First." })
  expect(post).toMatchObject({ slug: "hello-world", published: null })
  const pub = (await savePosts(dir, { op: "publish-post", post: post.id, published: true }))[0].published
  expect(pub).toMatch(/^\d{4}-/)
  await savePosts(dir, { op: "edit-post", post: post.id, title: "Renamed", body: "Second." })
  const [edited] = await readPosts(dir)
  expect(edited).toMatchObject({ slug: "hello-world", title: "Renamed", published: pub })
  await expect(savePosts(dir, { op: "publish-post", post: post.id, published: "true" })).rejects.toThrow()
  await expect(savePosts(dir, { op: "delete-post", post: newId() })).rejects.toThrow("Unknown post")
  await expect(savePosts(temp(), { op: "delete-post", post: newId() })).rejects.toThrow("Unknown post")
  writeFileSync(join(dir, "posts.json"), JSON.stringify({ posts: [edited, { ...edited, id: "../x" }, { ...edited, id: newId(), slug: "../../etc" }, { ...edited, id: newId(), published: "soon" }] }))
  expect((await readPosts(dir)).map((p) => p.id)).toEqual([edited.id])
})

test("album covers and moving photos between albums", () => {
  const photo = () => ({ id: newId(), name: "p", caption: "", width: 1, height: 1, added: "2026-11-29" })
  const [a1, a2] = [photo(), photo()]
  const index: GalleryIndex = { albums: [{ id: newId(), slug: "a", name: "A", photos: [a1, a2] }, { id: newId(), slug: "b", name: "B", photos: [] }] }
  const [A, B] = index.albums
  expect(coverOf(A)).toBe(a1)
  applyEdit(index, { op: "set-cover", album: A.id, photo: a2.id })
  expect(coverOf(A)).toBe(a2)
  expect(() => applyEdit(index, { op: "set-cover", album: B.id, photo: a2.id })).toThrow("Unknown photo")
  expect(() => applyEdit(index, { op: "move-photo", album: A.id, photo: a2.id, to: A.id })).toThrow()
  expect(() => applyEdit(index, { op: "move-photo", album: A.id, photo: a2.id, to: newId() })).toThrow("Unknown album")
  applyEdit(index, { op: "move-photo", album: A.id, photo: a2.id, to: B.id })
  expect(A.photos).toEqual([a1])
  expect(A.cover).toBeUndefined()
  expect(B.photos).toEqual([a2])
})

test("the sign in log keeps the latest 50 attempts and nothing but time, outcome and client", () => {
  for (let i = 0; i < 60; i++) recordAttempt(i % 2 ? "wrong" : "signed in", `198.51.100.${i}`)
  const list = recentAttempts()
  expect(list).toHaveLength(50)
  expect(list[0].client).toBe("198.51.100.59")
  expect(Object.keys(list[0]).sort()).toEqual(["at", "client", "outcome"])
})

test("a heading ends with its line, with or without a blank line around it", () => {
  expect(blocks("Intro\n## Next\nMore soon.\n\n# End")).toEqual(["Intro", "## Next", "More soon.", "# End"])
  expect(summary("## Next\nMore soon.")).toBe("More soon.")
})
