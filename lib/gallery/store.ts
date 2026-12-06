// The gallery on disk: GALLERY_DIR/index.json lists every album and photo,
// GALLERY_DIR/photos holds the images under random names. Paths are only
// ever built from ids this code made (32 hex characters), never from
// anything a request sent. The index is replaced atomically and every change
// runs one at a time.
import { randomBytes } from "node:crypto"
import { mkdir, open, realpath, rename, unlink, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { galleryAllowed } from "./config"

export interface Photo {
  id: string
  name: string
  /** Shown under the photo and used as its alt text. */
  caption: string
  width: number
  height: number
  added: string
}

export interface Album {
  id: string
  slug: string
  name: string
  photos: Photo[]
  /** The photo shown for the album in the list; the first photo when unset. */
  cover?: string
}

export interface GalleryIndex {
  albums: Album[]
}

export class GalleryError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

const ID = /^[a-f0-9]{32}$/
export const isId = (value: unknown): value is string => typeof value === "string" && ID.test(value)
export const newId = () => randomBytes(16).toString("hex")

export const NAME_MAX = 120
export const CAPTION_MAX = 500
export const ALBUMS_MAX = 200
export const PHOTOS_MAX = 2000

/** The file for one photo. Throws for anything but an id this code made. */
export function photoFile(dir: string, id: string, thumb = false): string {
  if (!isId(id)) throw new GalleryError("Unknown photo", 404)
  const folder = join(dir, "photos")
  const file = join(folder, `${id}${thumb ? "-t" : ""}.webp`)
  if (dirname(file) !== folder) throw new GalleryError("Unknown photo", 404)
  return file
}

/** Short visible text: no control or direction override characters, single spaces, a length limit. */
export function cleanText(value: unknown, max: number, label: string, required = true): string {
  if (typeof value !== "string") throw new GalleryError(`${label} is missing`)
  const text = value.normalize("NFC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim()
  if (required && !text) throw new GalleryError(`${label} is empty`)
  if ([...text].length > max) throw new GalleryError(`${label} is longer than ${max} characters`)
  return text
}

export function slugFor(name: string, taken: string[]): string {
  const base = name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48).replace(/-+$/, "") || "album"
  let slug = base
  for (let n = 2; taken.includes(slug); n++) slug = `${base}-${n}`
  return slug
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

/** Keeps only well formed records, so a hand edited index cannot smuggle in a path. */
function validIndex(raw: unknown): GalleryIndex {
  const albums = (raw as GalleryIndex | null)?.albums
  if (!Array.isArray(albums)) return { albums: [] }
  const str = (v: unknown) => typeof v === "string"
  const num = (v: unknown) => Number.isInteger(v) && (v as number) > 0
  return {
    albums: albums
      .filter((a) => a && isId(a.id) && str(a.slug) && SLUG.test(a.slug) && str(a.name) && Array.isArray(a.photos))
      .map((a) => {
        const photos = a.photos
          .filter((p) => p && isId(p.id) && str(p.name) && str(p.caption) && num(p.width) && num(p.height) && str(p.added))
          .map((p) => ({ id: p.id, name: p.name, caption: p.caption, width: p.width, height: p.height, added: p.added }))
        const cover = photos.some((p) => p.id === a.cover) ? { cover: a.cover } : {}
        return { id: a.id, slug: a.slug, name: a.name, photos, ...cover }
      }),
  }
}


const indexFile = (dir: string) => join(dir, "index.json")

export type Stamped<T> = Map<string, { stamp: string; value: T }>

/**
 * Reads a file and parses it, or hands back the last result while the file's size, time and number are unchanged,
 * so a page costs one open instead of reading and checking everything. One handle does both the stat and the read,
 * so the stamp always belongs to what was read. Callers must not change what they get; code that edits copies it.
 * shortcut: nothing is evicted, which is fine for the two files kept here; use a small LRU for more.
 */
export async function readStamped<T>(cache: Stamped<T>, file: string, parse: (text: string) => T): Promise<T> {
  const handle = await open(file, "r")
  try {
    const { mtimeMs, size, ino } = await handle.stat()
    const stamp = `${mtimeMs}:${size}:${ino}`
    const hit = cache.get(file)
    if (hit?.stamp === stamp) return hit.value
    const value = parse(await handle.readFile("utf8"))
    cache.set(file, { stamp, value })
    return value
  } finally {
    await handle.close()
  }
}

const parsed: Stamped<GalleryIndex> = new Map()

export async function readIndex(dir: string): Promise<GalleryIndex> {
  try {
    return await readStamped(parsed, indexFile(dir), (text) => validIndex(JSON.parse(text)))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return { albums: [] }
    throw err
  }
}

/** Creates the folders and applies the folder rule again with links resolved. */
export async function prepare(dir: string, app = process.cwd()) {
  await mkdir(join(dir, "photos"), { recursive: true, mode: 0o700 })
  const [real, root] = await Promise.all([realpath(/* turbopackIgnore: true */ dir), realpath(/* turbopackIgnore: true */ app)])
  if (!galleryAllowed(root, real)) throw new GalleryError("GALLERY_DIR resolves to a folder that cannot hold the gallery", 500)
}

/** Replaces GALLERY_DIR/<name> whole: write a temporary file, then rename it over the old one. */
export async function writeJson(dir: string, name: string, data: unknown) {
  const temp = join(dir, `.${name}-${newId()}.tmp`)
  await writeFile(temp, JSON.stringify(data, null, 1), { mode: 0o600, flag: "wx" })
  // Rename replaces the old file in one step. Windows can refuse while a
  // reader has the file open, so try a few times.
  for (let attempt = 0; ; attempt++) {
    try {
      return await rename(temp, join(dir, name))
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (attempt >= 5 || (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES")) {
        await unlink(temp).catch(() => {})
        throw err
      }
      await new Promise((r) => setTimeout(r, 20 * (attempt + 1)))
    }
  }
}

function queue(): { tail: Promise<unknown> } {
  const key = Symbol.for("rejectos.gallery.queue")
  const g = globalThis as unknown as Record<symbol, { tail: Promise<unknown> } | undefined>
  return (g[key] ??= { tail: Promise.resolve() })
}

/** Runs `task` after every change queued before it, so files in GALLERY_DIR change one at a time. */
export function queued<T>(task: () => Promise<T>): Promise<T> {
  const q = queue()
  const run = q.tail.then(task)
  q.tail = run.catch(() => {})
  return run
}

/** Runs one change against the index: read, change, write, one at a time. */
export const change = <T>(dir: string, edit: (index: GalleryIndex) => T | Promise<T>): Promise<{ index: GalleryIndex; result: T }> =>
  queued(async () => {
    await prepare(dir)
    const index = structuredClone(await readIndex(dir))
    const result = await edit(index)
    await writeJson(dir, "index.json", index)
    return { index, result }
  })

export const removeFiles = (dir: string, ids: string[]) =>
  Promise.all(ids.flatMap((id) => [photoFile(dir, id), photoFile(dir, id, true)].map((f) => unlink(f).catch(() => {}))))

export function findAlbum(index: GalleryIndex, id: unknown): Album {
  const album = isId(id) ? index.albums.find((a) => a.id === id) : undefined
  if (!album) throw new GalleryError("Unknown album", 404)
  return album
}

function reorder<T extends { id: string }>(items: T[], ids: unknown): T[] {
  if (!Array.isArray(ids) || ids.length !== items.length || new Set(ids).size !== ids.length) throw new GalleryError("The new order must list each item once")
  return ids.map((id) => {
    const item = items.find((x) => x.id === id)
    if (!item) throw new GalleryError("The new order must list each item once")
    return item
  })
}

export type Edit =
  | { op: "create-album"; name: unknown }
  | { op: "rename-album"; album: unknown; name: unknown }
  | { op: "order-albums"; ids: unknown }
  | { op: "delete-album"; album: unknown }
  | { op: "edit-photo"; album: unknown; photo: unknown; name: unknown; caption: unknown }
  | { op: "order-photos"; album: unknown; ids: unknown }
  | { op: "delete-photo"; album: unknown; photo: unknown }
  | { op: "set-cover"; album: unknown; photo: unknown }
  | { op: "move-photo"; album: unknown; photo: unknown; to: unknown }

/** Applies one admin change in place. Returns the ids of photos whose files should go. */
export function applyEdit(index: GalleryIndex, edit: Edit): string[] {
  switch (edit.op) {
    case "create-album": {
      if (index.albums.length >= ALBUMS_MAX) throw new GalleryError(`At most ${ALBUMS_MAX} albums`)
      const name = cleanText(edit.name, NAME_MAX, "Album name")
      index.albums.push({ id: newId(), slug: slugFor(name, index.albums.map((a) => a.slug)), name, photos: [] })
      return []
    }
    case "rename-album":
      // The address stays the same so links already shared keep working.
      findAlbum(index, edit.album).name = cleanText(edit.name, NAME_MAX, "Album name")
      return []
    case "order-albums":
      index.albums = reorder(index.albums, edit.ids)
      return []
    case "delete-album": {
      const album = findAlbum(index, edit.album)
      index.albums = index.albums.filter((a) => a !== album)
      return album.photos.map((p) => p.id)
    }
    case "edit-photo": {
      const photo = findPhoto(findAlbum(index, edit.album), edit.photo)
      photo.name = cleanText(edit.name, NAME_MAX, "Name")
      photo.caption = cleanText(edit.caption, CAPTION_MAX, "Caption", false)
      return []
    }
    case "order-photos": {
      const album = findAlbum(index, edit.album)
      album.photos = reorder(album.photos, edit.ids)
      return []
    }
    case "delete-photo": {
      const album = findAlbum(index, edit.album)
      const photo = findPhoto(album, edit.photo)
      album.photos = album.photos.filter((p) => p !== photo)
      if (album.cover === photo.id) delete album.cover
      return [photo.id]
    }
    case "set-cover": {
      const album = findAlbum(index, edit.album)
      album.cover = findPhoto(album, edit.photo).id
      return []
    }
    case "move-photo": {
      const album = findAlbum(index, edit.album)
      const photo = findPhoto(album, edit.photo)
      const to = findAlbum(index, edit.to)
      if (to === album) throw new GalleryError("The photo is already in that album")
      album.photos = album.photos.filter((p) => p !== photo)
      if (album.cover === photo.id) delete album.cover
      to.photos.push(photo)
      return []
    }
    default:
      throw new GalleryError("Unknown change")
  }
}

function findPhoto(album: Album, id: unknown): Photo {
  const photo = isId(id) ? album.photos.find((p) => p.id === id) : undefined
  if (!photo) throw new GalleryError("Unknown photo", 404)
  return photo
}

export const countPhotos = (index: GalleryIndex) => index.albums.reduce((n, a) => n + a.photos.length, 0)

/** True when the index lists this photo id; the image route serves nothing else. */
export const listed = (index: GalleryIndex, id: string) => index.albums.some((a) => a.photos.some((p) => p.id === id))
