import "server-only"
import { describe, type ActivityItem, type GitHubEvent } from "./github"

// Public GitHub data, fetched on the server only. GITHUB_TOKEN is optional
// (public read only); the hourly revalidation stays far under the
// unauthenticated limit without it.
const USER = "RejectModders"

/** Recent public events, or null when GitHub cannot be reached. */
export async function recentActivity(limit = 25): Promise<ActivityItem[] | null> {
  const headers: Record<string, string> = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  try {
    const res = await fetch(`https://api.github.com/users/${USER}/events/public?per_page=60`, {
      headers,
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 3600, tags: ["github"] },
    })
    if (!res.ok) return null
    const events = (await res.json()) as GitHubEvent[]
    return events
      .map((e) => {
        const d = describe(e)
        return d ? { ...d, id: e.id, at: e.created_at } : null
      })
      .filter((x): x is ActivityItem => x !== null)
      .slice(0, limit)
  } catch {
    return null
  }
}
