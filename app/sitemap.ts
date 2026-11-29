import type { MetadataRoute } from "next"
import { publicAlbums } from "@/lib/gallery/public"
import { publicPosts } from "@/lib/gallery/posts"
import { pageUrl } from "@/lib/jsonld"
import { routes, writingApp } from "@/lib/registry"

// lastModified is the date the content changed, never the build time. Photo
// albums and posts are read on each request, so a new upload or post shows up at once.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const albums = (await publicAlbums()).map((a) => ({
    url: pageUrl(`/photos/${a.slug}`),
    lastModified: a.photos.reduce((latest, p) => (p.added > latest ? p.added : latest), a.photos[0].added),
  }))
  const pages = routes
    .filter((r) => r.index)
    .map((r) => ({
      url: pageUrl(r.href),
      // The album list changes when a photo is added.
      lastModified: r.href === "/photos" ? albums.reduce((latest, a) => (a.lastModified > latest ? a.lastModified : latest), r.updated as string) : r.updated,
    }))
  // Writing is listed only while a post is published.
  const posts = (await publicPosts()).map((p) => ({ url: pageUrl(`/writing/${p.slug}`), lastModified: p.updated > p.published! ? p.updated : p.published! }))
  const writing = posts.length ? [{ url: pageUrl(writingApp.href), lastModified: posts.reduce((latest, p) => (p.lastModified > latest ? p.lastModified : latest), posts[0].lastModified) }] : []
  return [...pages, ...albums, ...writing, ...posts]
}
