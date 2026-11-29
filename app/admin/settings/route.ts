// Status, announcement and playlist changes from the admin page. The public
// pages are static, so a save marks them all for rendering again on their
// next visit.
import { revalidatePath } from "next/cache"
import { allow, failure, json, notFound, readChange } from "@/lib/admin/guard"
import { saveSettings, type SettingsEdit } from "@/lib/gallery/settings"

export async function POST(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  const edit = await readChange<SettingsEdit>(req)
  if (edit instanceof Response) return edit
  try {
    const settings = await saveSettings(ok.config.dir, edit)
    revalidatePath("/", "layout")
    return json({ settings })
  } catch (err) {
    return failure(err)
  }
}

export const GET = notFound
