// Owner settings that change what visitors read: the work status, the "right
// now" list, an announcement and the Music playlist. They live in
// GALLERY_DIR/settings.json next to the photos. Every field is checked when
// it is saved and again when it is read; a missing or broken field falls back
// to content/, so with nothing saved the site reads exactly as it always has.
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { playlist as defaultPlaylist } from "@/content/music"
import { profile } from "@/content/profile"
import { galleryDir } from "./config"
import { cleanText, GalleryError, prepare, queued, writeJson } from "./store"

export const LINE_MAX = 120
export const NOW_MAX = 8
export const NOW_ITEM_MAX = 200
export const NOTE_MAX = 280
export const URL_MAX = 500
export const PLAYLIST_NAME_MAX = 80
const FILE_MAX = 64 * 1024

export interface Settings {
  status?: { open: boolean; line: string }
  now?: string[]
  announcement?: { on: boolean; text: string; href: string }
  playlist?: { id: string; name: string }
}

const bool = (v: unknown, label: string) => {
  if (typeof v !== "boolean") throw new GalleryError(`${label} must be on or off`)
  return v
}

/** An https address without a user name or password, or "" for none. */
export function httpsUrl(value: unknown): string {
  if (value === "" || value === undefined || value === null) return ""
  if (typeof value !== "string" || value.length > URL_MAX) throw new GalleryError(`The link must be an https address up to ${URL_MAX} characters`)
  let url: URL
  try {
    url = new URL(value.trim())
  } catch {
    throw new GalleryError("The link must be an https address")
  }
  if (url.protocol !== "https:" || url.username || url.password || !url.hostname.includes(".")) throw new GalleryError("The link must be an https address")
  return url.href
}

const PLAYLIST_ID = /^[A-Za-z0-9]{22}$/

/** The playlist id from an open.spotify.com playlist address; everything else in it is dropped. */
export function playlistId(value: unknown): string {
  let url: URL | null = null
  try {
    url = typeof value === "string" && value.length <= URL_MAX ? new URL(value.trim()) : null
  } catch {}
  const m = url && url.protocol === "https:" && url.hostname === "open.spotify.com" ? /^(?:\/intl-[a-z]{2}(?:-[a-z]{2})?)?\/playlist\/([A-Za-z0-9]{22})\/?$/i.exec(url.pathname) : null
  if (!m) throw new GalleryError("Paste a playlist address from open.spotify.com, like https://open.spotify.com/playlist/...")
  return m[1]
}

// One checker per field, for what is saved and for what is read back.
const fields = {
  status: (v: Settings["status"]) => ({ open: bool(v?.open, "Open to opportunities"), line: cleanText(v?.line ?? "", LINE_MAX, "Status line", false) }),
  now: (v: unknown) => {
    if (!Array.isArray(v)) throw new GalleryError("The list is missing")
    const items = v.map((item) => cleanText(item, NOW_ITEM_MAX, "Each line", false)).filter(Boolean)
    if (!items.length || items.length > NOW_MAX) throw new GalleryError(`The list needs 1 to ${NOW_MAX} lines`)
    return items
  },
  announcement: (v: Settings["announcement"]) => {
    const on = bool(v?.on, "The announcement")
    const text = cleanText(v?.text ?? "", NOTE_MAX, "Message", on)
    return { on, text, href: httpsUrl(v?.href) }
  },
  playlist: (v: Settings["playlist"]) => {
    if (typeof v?.id !== "string" || !PLAYLIST_ID.test(v.id)) throw new GalleryError("Unknown playlist")
    return { id: v.id, name: cleanText(v.name, PLAYLIST_NAME_MAX, "Playlist name") }
  },
}

type Field = keyof typeof fields

/** Keeps the fields that pass their checker, so a hand edited file cannot put anything else on a page. */
export function validSettings(raw: unknown): Settings {
  const out: Settings = {}
  if (!raw || typeof raw !== "object") return out
  for (const key of Object.keys(fields) as Field[]) {
    if (!(key in raw)) continue
    try {
      Object.assign(out, { [key]: fields[key]((raw as Record<string, never>)[key]) })
    } catch {}
  }
  return out
}

export async function readSettings(dir: string): Promise<Settings> {
  try {
    const text = await readFile(join(dir, "settings.json"), "utf8")
    return text.length > FILE_MAX ? {} : validSettings(JSON.parse(text))
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {}
    if (err instanceof SyntaxError) return {}
    throw err
  }
}

export type SettingsEdit =
  | { op: "status"; open: unknown; line: unknown; now: unknown }
  | { op: "announcement"; on: unknown; text: unknown; href: unknown }
  | { op: "playlist"; url: unknown; name: unknown }

/** Applies one change and saves the file whole. Throws a GalleryError for bad input, leaving the file as it was. */
export function saveSettings(dir: string, edit: SettingsEdit): Promise<Settings> {
  return queued(async () => {
    await prepare(dir)
    const next = await readSettings(dir)
    switch (edit.op) {
      case "status":
        next.status = fields.status({ open: edit.open, line: edit.line } as Settings["status"])
        next.now = fields.now(edit.now)
        break
      case "announcement":
        next.announcement = fields.announcement(edit as unknown as Settings["announcement"])
        break
      case "playlist":
        next.playlist = fields.playlist({ id: playlistId(edit.url), name: edit.name } as Settings["playlist"])
        break
      default:
        throw new GalleryError("Unknown change")
    }
    await writeJson(dir, "settings.json", next)
    return next
  })
}

/** What the public pages show. Read at build time and again whenever a save revalidates the pages. */
export async function siteSettings() {
  const dir = galleryDir()
  let s: Settings = {}
  try {
    if (dir) s = await readSettings(dir)
  } catch {
    console.warn(JSON.stringify({ event: "settings.unreadable" }))
  }
  return view(s)
}

/** Saved settings over the defaults in content/. With nothing saved, exactly what the site always showed. */
export function view(s: Settings = {}) {
  const open = s.status?.open ?? true
  return {
    open,
    label: open ? profile.status.label : "Not looking for work right now",
    line: s.status?.line ?? "",
    now: s.now ?? profile.now,
    announcement: s.announcement?.on ? { text: s.announcement.text, href: s.announcement.href } : null,
    playlist: s.playlist
      ? { name: s.playlist.name, href: `https://open.spotify.com/playlist/${s.playlist.id}`, embed: `https://open.spotify.com/embed/playlist/${s.playlist.id}` }
      : defaultPlaylist,
  }
}

export type SiteSettings = ReturnType<typeof view>

/** The About page's "off the clock" cards, naming the playlist the Music app plays. */
export const offTheClock = (playlistName: string) =>
  profile.offTheClock.map((o) => (o.title === "Music" ? { ...o, body: `My playlist is called ${playlistName}.` } : o))
