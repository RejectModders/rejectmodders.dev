// Album and photo changes from the admin page, one JSON change per request.
import { allow, decode, failure, json, notFound, readBody } from "@/lib/admin/guard"
import { applyEdit, change, removeFiles, type Edit } from "@/lib/gallery/store"

export async function POST(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  const body = await readBody(req, 64 * 1024)
  if (!body) return json({ error: "Too large." }, 413)
  let edit: Edit
  try {
    edit = JSON.parse(decode(body))
    if (!edit || typeof edit !== "object" || typeof edit.op !== "string") throw new Error()
  } catch {
    return json({ error: "Expected one change as JSON." }, 400)
  }
  try {
    const { index, result } = await change(ok.config.dir, (i) => applyEdit(i, edit))
    await removeFiles(ok.config.dir, result)
    return json({ index })
  } catch (err) {
    return failure(err)
  }
}

export const GET = notFound
