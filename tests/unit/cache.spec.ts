import { expect, test } from "@playwright/test"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { readPosts, savePosts } from "../../lib/gallery/posts"
import { applyEdit, change, newId, readIndex } from "../../lib/gallery/store"

const temp = () => mkdtempSync(join(tmpdir(), "rejectos-cache-"))

test("the posts are read again when the file changes, even by hand, and a refused save changes nothing", async () => {
  const dir = temp()
  expect(await readPosts(dir)).toEqual([])
  const [post] = await savePosts(dir, { op: "create-post", title: "Cached", body: "One." })
  expect((await readPosts(dir)).map((p) => p.title)).toEqual(["Cached"])
  await expect(savePosts(dir, { op: "edit-post", post: post.id, title: "Other", body: "   " })).rejects.toThrow()
  expect((await readPosts(dir))[0]).toMatchObject({ title: "Cached", body: "One." })
  await savePosts(dir, { op: "edit-post", post: post.id, title: "Edited", body: "Two." })
  expect((await readPosts(dir))[0]).toMatchObject({ title: "Edited", body: "Two." })
  writeFileSync(join(dir, "posts.json"), "{ not json")
  expect(await readPosts(dir)).toEqual([])
  writeFileSync(join(dir, "posts.json"), JSON.stringify({ posts: [] }))
  expect(await readPosts(dir)).toEqual([])
})

test("the photo index is read again when the file changes, and a failed edit never reaches readers", async () => {
  const dir = temp()
  expect((await readIndex(dir)).albums).toEqual([])
  const index = { albums: [{ id: newId(), slug: "a", name: "A", photos: [] }] }
  writeFileSync(join(dir, "index.json"), JSON.stringify(index))
  expect((await readIndex(dir)).albums.map((a) => a.name)).toEqual(["A"])
  writeFileSync(join(dir, "index.json"), JSON.stringify({ albums: [{ ...index.albums[0], name: "Renamed to something longer" }] }))
  expect((await readIndex(dir)).albums.map((a) => a.name)).toEqual(["Renamed to something longer"])
  const id = (await readIndex(dir)).albums[0].id
  // The edit changes its copy, then fails: readers must still see the file's contents.
  await expect(change(dir, (copy) => { applyEdit(copy, { op: "rename-album", album: id, name: "Half done" }); throw new Error("stop") })).rejects.toThrow("stop")
  expect((await readIndex(dir)).albums[0].name).toBe("Renamed to something longer")
})
