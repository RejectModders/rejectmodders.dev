// Album and photo changes from the admin page, one JSON change per request.
import { allow, failure, json, notFound, readChange } from "@/lib/admin/guard"
import { applyEdit, change, removeFiles, type Edit } from "@/lib/gallery/store"

export async function POST(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  const edit = await readChange<Edit>(req)
  if (edit instanceof Response) return edit
  try {
    const { index, result } = await change(ok.config.dir, (i) => applyEdit(i, edit))
    await removeFiles(ok.config.dir, result)
    return json({ index })
  } catch (err) {
    return failure(err)
  }
}

export const GET = notFound
