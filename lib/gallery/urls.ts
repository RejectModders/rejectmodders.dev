// Photo addresses, shared by the server pages and the browser.
export const photoUrl = (id: string, thumb = false) => `/media/${id}${thumb ? "-t" : ""}.webp`

/** A full size gallery photo on this site, the only kind that may become a wallpaper besides drawings. */
export const isPhotoUrl = (value: unknown): value is string => typeof value === "string" && /^\/media\/[a-f0-9]{32}\.webp$/.test(value)
