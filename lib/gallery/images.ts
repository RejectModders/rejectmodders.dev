// Every upload is decoded and drawn again by sharp. Only the new pixels are
// kept: EXIF (camera, time, GPS location), XMP, IPTC and colour profiles are
// all dropped, and anything that is not really a photo fails to decode.
import sharp from "sharp"

export const MAX_FILE_BYTES = 20 * 1024 * 1024
export const MAX_FILES = 12
/** Requests larger than this are cut off before they are read. */
export const MAX_UPLOAD_BYTES = 64 * 1024 * 1024
/** Against decompression bombs: a tiny file that claims a huge picture is refused before decoding. */
export const MAX_PIXELS = 50_000_000
export const FULL_SIZE = 2560
export const THUMB_SIZE = 640

export type Kind = "jpeg" | "png" | "webp" | "avif"

/** The type, from the bytes alone. The name and the browser's stated type are ignored. */
export function sniff(b: Uint8Array): Kind | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to))
  if (b.length < 16) return null
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg"
  if ([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return "png"
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp"
  if (ascii(4, 8) !== "ftyp") return null
  // Some encoders write the generic "mif1" or "msf1" brand first and list AVIF among the compatible brands.
  const end = Math.min(b.length, ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0, 64)
  const brands = [ascii(8, 12)]
  for (let at = 16; at + 4 <= end; at += 4) brands.push(ascii(at, at + 4))
  const avif = (x: string) => x === "avif" || x === "avis"
  if (avif(brands[0]) || (["mif1", "msf1"].includes(brands[0]) && brands.slice(1).some(avif))) return "avif"
  return null
}

// What sharp calls each accepted type once it has read the header.
const FORMAT: Record<Kind, string> = { jpeg: "jpeg", png: "png", webp: "webp", avif: "heif" }

export interface Processed {
  full: Buffer
  thumb: Buffer
  width: number
  height: number
}

export type Outcome = { ok: true; image: Processed } | { ok: false; reason: string }

export async function processImage(bytes: Uint8Array): Promise<Outcome> {
  const no = (reason: string): Outcome => ({ ok: false, reason })
  if (bytes.length === 0) return no("The file is empty.")
  if (bytes.length > MAX_FILE_BYTES) return no(`Larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`)
  const kind = sniff(bytes)
  if (!kind) return no("Only JPEG, PNG, WebP and AVIF photos are accepted.")
  const input = { limitInputPixels: MAX_PIXELS, failOn: "error" as const, animated: false }
  try {
    const meta = await sharp(bytes, input).metadata()
    if (meta.format !== FORMAT[kind]) return no("The file is not the picture it claims to be.")
    if (!meta.width || !meta.height || meta.width * meta.height > MAX_PIXELS) return no("The picture is too large.")
    const box = (size: number) => ({ width: size, height: size, fit: "inside" as const, withoutEnlargement: true })
    // rotate() turns the pixels upright from the EXIF orientation before it
    // is dropped. The original is decoded once; the thumbnail is drawn from
    // the smaller copy, which keeps memory low for large photos.
    const full = await sharp(bytes, input).rotate().resize(box(FULL_SIZE)).webp({ quality: 82 }).toBuffer({ resolveWithObject: true })
    const thumb = await sharp(full.data).resize(box(THUMB_SIZE)).webp({ quality: 74 }).toBuffer({ resolveWithObject: true })
    return { ok: true, image: { full: full.data, thumb: thumb.data, width: full.info.width, height: full.info.height } }
  } catch {
    return no("The picture could not be read.")
  }
}
