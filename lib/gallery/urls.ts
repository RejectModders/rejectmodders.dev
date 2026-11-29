// Photo addresses, shared by the server pages and the browser.
import type { Album } from "./store"
export const photoUrl = (id: string, thumb = false) => `/media/${id}${thumb ? "-t" : ""}.webp`

/** A full size gallery photo on this site, the only kind that may become a wallpaper besides drawings. */
export const isPhotoUrl = (value: unknown): value is string => typeof value === "string" && /^\/media\/[a-f0-9]{32}\.webp$/.test(value)

/** The album's chosen cover, or its first photo. */
export const coverOf = (album: Album) => album.photos.find((p) => p.id === album.cover) ?? album.photos[0]
