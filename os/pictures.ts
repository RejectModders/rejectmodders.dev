// Pictures the visitor draws in Paint, kept as PNG data in this browser.
import { isPhotoUrl } from "@/lib/gallery/urls"
import { list, saved } from "./saved"
import { STORAGE } from "./storage"

export interface Picture {
  id: string
  name: string
  data: string
  at: number
}

export const MAX_PICTURES = 12

/** Only PNG data made here ever reaches an image or the wallpaper. */
export const isPng = (data: unknown): data is string => typeof data === "string" && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(data)

export const pictures = saved(STORAGE.pictures, (raw) => list<Picture>(raw, (p) => typeof p.id === "string" && typeof p.name === "string" && isPng(p.data)))

/**
 * The desktop wallpaper picture: a copy of a drawing, so deleting it is safe,
 * or the address of a photo from the Photos app.
 */
export const wallpaperImage = saved(STORAGE.wallpaperImage, (raw) => (isPng(raw) || isPhotoUrl(raw) ? raw : ""))

/** The first drawing-N.png not in use. */
export function drawingName(taken: { name: string }[]) {
  const used = new Set(taken.map((p) => p.name))
  let n = 1
  while (used.has(`drawing-${n}.png`)) n++
  return `drawing-${n}.png`
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

/** Saves a drawing. Returns why it could not, or null. */
export function keepPicture(name: string, data: string): string | null {
  const all = pictures.get()
  if (all.length >= MAX_PICTURES) return `Pictures is full (${MAX_PICTURES}). Delete one first.`
  if (pictures.set([{ id: newId(), name, data, at: Date.now() }, ...all])) return null
  pictures.set(all)
  return "The browser has no room left to keep it."
}
