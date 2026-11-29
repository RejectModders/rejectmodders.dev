import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Header } from "@/components/content"
import { JsonLd } from "@/components/json-ld"
import { findPublicAlbum } from "@/lib/gallery/public"
import { coverOf, photoUrl } from "@/lib/gallery/urls"
import { breadcrumbs } from "@/lib/jsonld"
import { SITE_NAME } from "@/lib/site"
import { PhotoAlbum } from "@/os/apps/photos"
import { Window } from "@/os/wm/window"

type Props = { params: Promise<{ album: string }> }

const describe = (name: string, count: number) => `${name}: ${count === 1 ? "one photo" : `${count} photos`} in Liam Henry's Photos app on RejectOS.`

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const album = await findPublicAlbum((await params).album)
  if (!album) return {}
  const title = `${album.name} | Photos | ${SITE_NAME}`
  const href = `/photos/${album.slug}`
  const first = coverOf(album)
  const image = { url: photoUrl(first.id), width: first.width, height: first.height, alt: first.caption || first.name }
  return {
    title: { absolute: title },
    description: describe(album.name, album.photos.length),
    alternates: { canonical: href, languages: { en: href, "x-default": href } },
    openGraph: { title, description: describe(album.name, album.photos.length), url: href, type: "website", siteName: SITE_NAME, images: [image] },
    twitter: { card: "summary_large_image", title, description: describe(album.name, album.photos.length), images: [image] },
  }
}

export default async function AlbumPage({ params }: Props) {
  const album = await findPublicAlbum((await params).album)
  if (!album) notFound()
  const href = `/photos/${album.slug}`
  const meta = { href, app: "photos", name: album.name, path: `~/photos/${album.slug}`, docTitle: `${album.name} | Photos | ${SITE_NAME}`, icon: "camera" as const, size: [960, 680] as [number, number] }
  return (
    <Window meta={meta}>
      <article className="doc photos">
        <nav className="crumbs" aria-label="Breadcrumb">
          <span><Link href="/photos" prefetch={false}>Photos</Link></span>
          <span><span aria-hidden="true">/ </span><span aria-current="page">{album.name}</span></span>
        </nav>
        <Header kicker={`~/photos/${album.slug}`} title={album.name} />
        <PhotoAlbum
          album={album.name}
          photos={album.photos.map((p) => ({ id: p.id, name: p.name, caption: p.caption, width: p.width, height: p.height }))}
        />
      </article>
      <JsonLd nodes={[breadcrumbs([["Photos", "/photos"], [album.name, href]])]} />
    </Window>
  )
}
