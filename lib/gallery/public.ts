// What visitors see of the gallery: albums that have photos, read fresh on
// every request. With no GALLERY_DIR the Photos app is simply empty.
import { connection } from "next/server"
import { galleryDir } from "./config"
import { readIndex, type Album } from "./store"

export async function publicAlbums(): Promise<Album[]> {
  await connection()
  const dir = galleryDir()
  if (!dir) return []
  try {
    return (await readIndex(dir)).albums.filter((a) => a.photos.length > 0)
  } catch {
    console.warn(JSON.stringify({ event: "gallery.unreadable" }))
    return []
  }
}

export const findPublicAlbum = async (slug: string) => (await publicAlbums()).find((a) => a.slug === slug)
