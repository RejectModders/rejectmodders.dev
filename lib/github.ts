// Turns one public GitHub event into a line for the Activity app.

export interface ActivityItem {
  id: string
  repo: string
  text: string
  href: string
  at: string
}

export interface GitHubEvent {
  id: string
  type: string
  repo: { name: string }
  created_at: string
  payload: {
    action?: string
    ref?: string
    ref_type?: string
    pull_request?: { number: number }
    issue?: { number: number; title?: string; html_url?: string }
    release?: { tag_name?: string; html_url?: string }
  }
}

const VERBS: Record<string, string> = { opened: "Opened", closed: "Closed", merged: "Merged", reopened: "Reopened" }

export function describe(e: GitHubEvent): Omit<ActivityItem, "id" | "at"> | null {
  const repo = e.repo.name
  const repoUrl = `https://github.com/${repo}`
  const p = e.payload
  switch (e.type) {
    case "PushEvent": {
      const branch = p.ref?.replace("refs/heads/", "")
      if (!branch) return { repo, text: "Pushed", href: `${repoUrl}/commits` }
      return { repo, text: `Pushed to ${branch}`, href: `${repoUrl}/commits/${branch.split("/").map(encodeURIComponent).join("/")}` }
    }
    case "PullRequestEvent": {
      const pr = p.pull_request
      if (!pr) return null
      const verb = VERBS[p.action ?? ""] ?? "Updated"
      return { repo, text: `${verb} pull request #${pr.number}`, href: `${repoUrl}/pull/${pr.number}` }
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
