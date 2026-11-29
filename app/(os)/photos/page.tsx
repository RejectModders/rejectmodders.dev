import Link from "next/link"
import { Header } from "@/components/content"
import { publicAlbums } from "@/lib/gallery/public"
import { coverOf, photoUrl } from "@/lib/gallery/urls"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import "@/os/apps/photos.css"

export const metadata = pageMetadata("/photos")

export default async function PhotosPage() {
  const albums = await publicAlbums()
  return (
    <AppWindow href="/photos">
      <article className="doc photos">
        <Header kicker="~/photos" title="Photos" />
        {albums.length ? (
          <ul className="albums" aria-label="Albums">
            {albums.map((a) => [a, coverOf(a)] as const).map(([a, cover]) => (
              <li key={a.id}>
                <Link href={`/photos/${a.slug}`} prefetch={false}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- the image optimiser is off on this site */}
                  <img src={photoUrl(cover.id, true)} alt="" width={cover.width} height={cover.height} loading="lazy" />
                  <span className="album-name">{a.name}</span>
                  <span className="muted">{a.photos.length === 1 ? "1 photo" : `${a.photos.length} photos`}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">No photos yet. The film is still being developed, so check back soon.</p>
        )}
      </article>
    </AppWindow>
  )
}
