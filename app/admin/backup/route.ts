// The gallery as one .tar.gz, streamed to the owner's browser.
// A plain form post (so the browser saves it straight to disk), with the CSRF
// token in the form. Only the files the site writes go in, so a folder shared
// with anything else never puts it in a download. Links are never followed.
import type { Dirent } from "node:fs"
import { readdir, readFile } from "node:fs/promises"
import { join } from "node:path"
import { pipeline, Readable } from "node:stream"
import { createGzip } from "node:zlib"
import { allow, decode, failure, notFound, readBody, securityLog } from "@/lib/admin/guard"
import { prepare } from "@/lib/gallery/store"

const ROOT = "gallery/"
const OWN = /^((index|settings|posts)\.json|photos\/([a-f0-9]{32}(-t)?\.webp)?)$/

/** One ustar header block. Names are ASCII and short, since this code made every file in the folder. */
function tarHeader(name: string, size: number, mtime: number, dir = false): Buffer {
  const h = Buffer.alloc(512)
  const octal = (n: number, width: number) => `${Math.floor(n).toString(8).padStart(width - 1, "0")}\0`
  h.write(name, 0, 100, "ascii")
  h.write(octal(dir ? 0o700 : 0o600, 8), 100)
  h.write(octal(0, 8), 108)
  h.write(octal(0, 8), 116)
  h.write(octal(size, 12), 124)
  h.write(octal(mtime / 1000, 12), 136)
  h.write("        ", 148)
  h.write(dir ? "5" : "0", 156)
  h.write("ustar\u000000", 257)
  const sum = h.reduce((a, b) => a + b, 0)
  h.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148)
  return h
}

async function* walk(dir: string, rel: string, depth: number): AsyncGenerator<[string, string, Dirent]> {
  const items = await readdir(join(dir, rel), { withFileTypes: true })
  for (const item of items.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = rel ? `${rel}/${item.name}` : item.name
    if (item.isDirectory() && depth < 3) {
      yield [path, join(dir, path), item]
      yield* walk(dir, path, depth + 1)
    } else if (item.isFile() && !item.name.endsWith(".tmp")) yield [path, join(dir, path), item]
  }
}

async function* archive(dir: string): AsyncGenerator<Buffer> {
  const now = Date.now()
  yield tarHeader(ROOT, 0, now, true)
  for await (const [path, full, item] of walk(dir, "", 0)) {
    const name = `${ROOT}${path}${item.isDirectory() ? "/" : ""}`
    if (!OWN.test(name.slice(ROOT.length))) continue
    if (item.isDirectory()) {
      yield tarHeader(name, 0, now, true)
      continue
    }
    // Read whole so the size in the header always matches; a photo deleted meanwhile is skipped.
    const data = await readFile(full).catch(() => null)
    if (!data) continue
    yield tarHeader(name, data.length, now)
    yield data
    if (data.length % 512) yield Buffer.alloc(512 - (data.length % 512))
  }
  yield Buffer.alloc(1024)
}

export async function POST(req: Request) {
  const body = await readBody(req, 1024, 5000)
  const ok = allow(req, new URLSearchParams(decode(body ?? new Uint8Array())).get("csrf"))
  if (ok instanceof Response) return ok
  try {
    // Also refuses a folder that cannot hold the gallery once links are resolved.
    await prepare(ok.config.dir)
  } catch (err) {
    return failure(err)
  }
  securityLog("admin.backup")
  // pipeline ends the download, instead of leaving it hanging, if reading fails half way.
  const stream = createGzip()
  pipeline(Readable.from(archive(ok.config.dir)), stream, (err) => err && securityLog("admin.backup.failed", { kind: err.name }))
  const date = new Date().toISOString().slice(0, 10)
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="rejectos-gallery-${date}.tar.gz"`,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  })
}

export const GET = notFound
