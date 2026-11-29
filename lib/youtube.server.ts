import "server-only"
import { youtube } from "@/content/youtube"
import { parseFeed, type Video } from "./youtube"

/** The channel's latest uploads, newest first, or null when YouTube cannot be reached. */
export async function latestVideos(): Promise<Video[] | null> {
  try {
    const res = await fetch(youtube.feed, { signal: AbortSignal.timeout(2500), next: { revalidate: 3600, tags: ["youtube"] } })
    return res.ok ? parseFeed(await res.text()) : null
  } catch {
    return null
  }
}
