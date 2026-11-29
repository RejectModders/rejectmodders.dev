// Writing: create, edit, publish, unpublish and delete posts. The desktop
// shows the Writing icon only while a post is published, so a save marks
// every static page for rendering again.
import { revalidatePath } from "next/cache"
import { allow, failure, json, notFound, readChange } from "@/lib/admin/guard"
import { savePosts, type PostEdit } from "@/lib/gallery/posts"

export async function POST(req: Request) {
  const ok = allow(req)
  if (ok instanceof Response) return ok
  const edit = await readChange<PostEdit>(req)
  if (edit instanceof Response) return edit
  try {
    const posts = await savePosts(ok.config.dir, edit)
    revalidatePath("/", "layout")
    return json({ posts })
  } catch (err) {
    return failure(err)
  }
}

export const GET = notFound
