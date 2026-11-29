// Gallery images. Only names of the form <id>.webp or <id>-t.webp are
// understood, and only ids the index lists are served, so nothing else in
// the gallery folder (or anywhere else) can be reached from here.
import { readFile } from "node:fs/promises"
import { galleryDir } from "@/lib/gallery/config"
import { listed, photoFile, readIndex } from "@/lib/gallery/store"

const missing = () => new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } })

export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const m = /^([a-f0-9]{32})(-t)?\.webp$/.exec((await params).file)
  const dir = galleryDir()
  if (!m || !dir) return missing()
  try {
    if (!listed(await readIndex(dir), m[1])) return missing()
    const body = await readFile(photoFile(dir, m[1], Boolean(m[2])))
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(body.length),
        // Names are random and never reused, so browsers keep a photo for a
        // year. Cloudflare keeps it for a day, so a deleted photo leaves the
        // edge soon even if nobody purges it.
        "Cache-Control": "public, max-age=31536000, immutable",
        "CDN-Cache-Control": "public, max-age=86400",
      },
    })
  } catch {
    return missing()
  }
}
