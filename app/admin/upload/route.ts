// Photo uploads: multipart form with `album` and up to MAX_FILES `files`.
// Each file is checked and redrawn before anything touches the disk.
import { writeFile } from "node:fs/promises"
import { allow, failure, json, notFound, readBody } from "@/lib/admin/guard"
import { MAX_FILES, MAX_UPLOAD_BYTES, processImage, type Processed } from "@/lib/gallery/images"
import { change, cleanText, findAlbum, GalleryError, NAME_MAX, newId, photoFile, PHOTOS_MAX, countPhotos, prepare, readIndex, removeFiles, type Photo } from "@/lib/gallery/store"

/** A display name from the file name: no folders, no extension, plain text. */
function nameFrom(file: string): string {
  const base = file.replace(/^.*[\\/]/, "").replace(/\.[A-Za-z0-9]{1,5}$/, "")
  try {
    return cleanText([...base].slice(0, NAME_MAX).join(""), NAME_MAX, "Name")
  } catch {
    return "Photo"
  }
}

export async function POST(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  const { dir } = ok.config
  const type = req.headers.get("content-type") ?? ""
  if (!type.startsWith("multipart/form-data")) return json({ error: "Expected a file upload." }, 415)
  const body = await readBody(req, MAX_UPLOAD_BYTES)
  if (!body) return json({ error: `The upload is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` }, 413)
  let form: FormData
  try {
    form = await new Response(body as BodyInit, { headers: { "content-type": type } }).formData()
  } catch {
    return json({ error: "The upload could not be read." }, 400)
  }
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string")
  if (!files.length) return json({ error: "Choose at least one photo." }, 400)
  if (files.length > MAX_FILES) return json({ error: `At most ${MAX_FILES} photos at a time.` }, 400)
  const album = form.get("album")

  try {
    await prepare(dir)
    findAlbum(await readIndex(dir), album)
    const failed: { file: string; error: string }[] = []
    const ready: { name: string; image: Processed }[] = []
    for (const file of files) {
      const name = nameFrom(file.name)
      const out = await processImage(new Uint8Array(await file.arrayBuffer()))
      if (out.ok) ready.push({ name, image: out.image })
      else failed.push({ file: name, error: out.reason })
    }
    const photos: Photo[] = []
    try {
      for (const { name, image } of ready) {
        const id = newId()
        photos.push({ id, name, caption: "", width: image.width, height: image.height, added: new Date().toISOString() })
        // "wx" never overwrites: a name collision fails instead of replacing a photo.
        await writeFile(photoFile(dir, id), image.full, { flag: "wx", mode: 0o600 })
        await writeFile(photoFile(dir, id, true), image.thumb, { flag: "wx", mode: 0o600 })
      }
      const { index } = await change(dir, (index) => {
        if (countPhotos(index) + photos.length > PHOTOS_MAX) throw new GalleryError(`The gallery holds at most ${PHOTOS_MAX} photos.`)
        findAlbum(index, album).photos.push(...photos)
      })
      return json({ index, added: photos.length, failed }, failed.length && !photos.length ? 422 : 200)
    } catch (err) {
      await removeFiles(dir, photos.map((p) => p.id))
      throw err
    }
  } catch (err) {
    return failure(err)
  }
}

export const GET = notFound
