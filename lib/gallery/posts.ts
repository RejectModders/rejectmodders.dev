// Short posts for the Writing app, kept in GALLERY_DIR/posts.json. A post is
// plain text: blank lines between paragraphs, "# " and "## " for headings,
// and https links (bare, or as [label](https://...)). Nothing is ever
// rendered as HTML. Drafts never leave the admin page.
import { join } from "node:path"
import { connection } from "next/server"
import { galleryDir } from "./config"
import { cleanText, GalleryError, isId, newId, NAME_MAX, prepare, queued, readStamped, slugFor, writeJson, type Stamped } from "./store"

export const BODY_MAX = 20_000
export const POSTS_MAX = 200

export interface Post {
  id: string
  slug: string
  title: string
  body: string
  /** When it was first made public, or null for a draft. */
  published: string | null
  updated: string
}

/** Multi line text: no control or direction override characters except line breaks, at most one blank line in a row. */
export function cleanBody(value: unknown): string {
  if (typeof value !== "string") throw new GalleryError("The text is missing")
  const text = value
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
  if (!text) throw new GalleryError("The text is empty")
  if ([...text].length > BODY_MAX) throw new GalleryError(`The text is longer than ${BODY_MAX} characters`)
  return text
}

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/
const DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/

function validPost(p: Post): Post {
  if (!p || !isId(p.id) || typeof p.slug !== "string" || !SLUG.test(p.slug) || typeof p.updated !== "string" || !DATE.test(p.updated)) throw new GalleryError("Bad post")
  if (p.published !== null && (typeof p.published !== "string" || !DATE.test(p.published))) throw new GalleryError("Bad post")
  return { id: p.id, slug: p.slug, title: cleanText(p.title, NAME_MAX, "Title"), body: cleanBody(p.body), published: p.published, updated: p.updated }
}

function toPosts(text: string): Post[] {
  const raw: unknown = JSON.parse(text)
  const posts = Array.isArray((raw as { posts?: unknown })?.posts) ? (raw as { posts: Post[] }).posts : []
  return posts.slice(0, POSTS_MAX).flatMap((p) => {
    try {
      return [validPost(p)]
    } catch {
      return []
    }
  })
}

const parsed: Stamped<Post[]> = new Map()

/** The checked posts, kept until the file changes: callers read them and never change them. */
export async function readPosts(dir: string): Promise<Post[]> {
  try {
    return await readStamped(parsed, join(dir, "posts.json"), toPosts)
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT" || err instanceof SyntaxError) return []
    throw err
  }
}

export type PostEdit =
  | { op: "create-post"; title: unknown; body: unknown }
  | { op: "edit-post"; post: unknown; title: unknown; body: unknown }
  | { op: "publish-post"; post: unknown; published: unknown }
  | { op: "delete-post"; post: unknown }

/** Applies one change to the posts and saves them whole. */
export function savePosts(dir: string, edit: PostEdit): Promise<Post[]> {
  return queued(async () => {
    await prepare(dir)
    let posts = structuredClone(await readPosts(dir))
    const now = new Date().toISOString()
    const find = (id: unknown) => {
      const post = isId(id) ? posts.find((p) => p.id === id) : undefined
      if (!post) throw new GalleryError("Unknown post", 404)
      return post
    }
    switch (edit.op) {
      case "create-post": {
        if (posts.length >= POSTS_MAX) throw new GalleryError(`At most ${POSTS_MAX} posts`)
        const title = cleanText(edit.title, NAME_MAX, "Title")
        posts.unshift({ id: newId(), slug: slugFor(title, posts.map((p) => p.slug)), title, body: cleanBody(edit.body), published: null, updated: now })
        break
      }
      case "edit-post": {
        // The address stays the same so links already shared keep working.
        const post = find(edit.post)
        Object.assign(post, { title: cleanText(edit.title, NAME_MAX, "Title"), body: cleanBody(edit.body), updated: now })
        break
      }
      case "publish-post": {
        if (typeof edit.published !== "boolean") throw new GalleryError("Publish must be on or off")
        const post = find(edit.post)
        post.published = edit.published ? (post.published ?? now) : null
        break
      }
      case "delete-post": {
        const gone = find(edit.post)
        posts = posts.filter((p) => p !== gone)
        break
      }
      default:
        throw new GalleryError("Unknown change")
    }
    await writeJson(dir, "posts.json", { posts })
    return posts
  })
}

// shortcut: reads and checks posts.json on every call (the layout of each dynamic page, the Writing pages, the sitemap); cache it by mtime if there are ever hundreds of long posts.
async function published(): Promise<Post[]> {
  const dir = galleryDir()
  if (!dir) return []
  try {
    return (await readPosts(dir)).filter((p) => p.published).sort((a, b) => b.published!.localeCompare(a.published!))
  } catch {
    console.warn(JSON.stringify({ event: "posts.unreadable" }))
    return []
  }
}

/** Published posts, newest first, read fresh on every request. */
export async function publicPosts(): Promise<Post[]> {
  await connection()
  return published()
}

/** For the desktop: read when the layout is built and again after every save. */
export const hasPublishedPosts = async () => (await published()).length > 0

/** The paragraphs and headings of a post. A heading ends with its line, blank line or not. */
export const blocks = (body: string) => body.replace(/^##? .*$/gm, "\n$&\n").split(/\n{2,}/).map((block) => block.trim()).filter(Boolean)

/** The first paragraph as plain text, for descriptions and search results. */
export function summary(body: string, max = 160): string {
  const first = (blocks(body).find((b) => !b.startsWith("#")) ?? body).replace(/\[([^\]\n]{0,200})\]\([^)\s]{0,500}\)/g, "$1").replace(/\s+/g, " ").trim()
  if (first.length <= max) return first
  const cut = first.lastIndexOf(" ", max - 3)
  return `${first.slice(0, cut > 0 ? cut : max - 3).replace(/[,.:;]$/, "")}...`
}
