import type { MetadataRoute } from "next"
import { publicAlbums } from "@/lib/gallery/public"
import { pageUrl } from "@/lib/jsonld"
import { routes } from "@/lib/registry"

// lastModified is the date the content changed, never the build time. Photo
// albums are read on each request, so a new upload shows up at once.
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
  return [...pages, ...albums]
}
