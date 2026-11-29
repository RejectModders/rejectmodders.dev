import "server-only"

// Public GitHub data, fetched on the server only. GITHUB_TOKEN is optional
// (public read only); the hourly revalidation stays far under the
// unauthenticated limit without it.
const USER = "RejectModders"

export interface ActivityItem {
  id: string
  repo: string
  text: string
  href: string
  at: string
}

interface GitHubEvent {
  id: string
  type: string
  repo: { name: string }
  created_at: string
  payload: {
    action?: string
    ref?: string
    ref_type?: string
    size?: number
    commits?: unknown[]
    pull_request?: { number: number; title?: string; merged?: boolean; html_url?: string }
    issue?: { number: number; title?: string; html_url?: string }
    release?: { tag_name?: string; html_url?: string }
  }
}

function describe(e: GitHubEvent): Omit<ActivityItem, "id" | "at"> | null {
  const repo = e.repo.name
  const repoUrl = `https://github.com/${repo}`
  const p = e.payload
  switch (e.type) {
    case "PushEvent": {
      const n = p.size ?? p.commits?.length ?? 0
      return { repo, text: n ? `Pushed ${n} commit${n === 1 ? "" : "s"}` : "Pushed", href: `${repoUrl}/commits` }
    }
    case "PullRequestEvent": {
      const pr = p.pull_request
      if (!pr) return null
      const verb = p.action === "closed" ? (pr.merged ? "Merged" : "Closed") : p.action === "opened" ? "Opened" : "Updated"
      return { repo, text: `${verb} pull request #${pr.number}${pr.title ? `: ${pr.title}` : ""}`, href: pr.html_url ?? repoUrl }
    }
    case "IssuesEvent":
      return p.issue ? { repo, text: `${p.action === "closed" ? "Closed" : "Opened"} issue #${p.issue.number}`, href: p.issue.html_url ?? repoUrl } : null
    case "ReleaseEvent":
      return { repo, text: `Released ${p.release?.tag_name ?? "a new version"}`, href: p.release?.html_url ?? repoUrl }
    case "CreateEvent":
      return { repo, text: p.ref_type === "repository" ? "Created the repository" : `Created ${p.ref_type} ${p.ref ?? ""}`.trim(), href: repoUrl }
    case "WatchEvent":
      return { repo, text: "Starred", href: repoUrl }
    case "ForkEvent":
      return { repo, text: "Forked", href: repoUrl }
    default:
      return null
  }
}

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
