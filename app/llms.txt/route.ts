// A short guide to the site for AI assistants (llmstxt.org), made from the
// same content as the pages, so it can only say what they already say.
import { profile } from "@/content/profile"
import { projects } from "@/content/projects"
import type { Project } from "@/content/schema"
import { ventures } from "@/content/ventures"
import { pageUrl } from "@/lib/jsonld"
import { routes } from "@/lib/registry"
import { OS_NAME } from "@/lib/site"

export const dynamic = "force-static"

const project = (p: Project) => {
  const page = pageUrl(`/projects/${p.slug}`)
  const own = p.links.live ?? p.links.repo
  return `- [${p.name}](${own ?? page}): ${p.summary}${p.status === "archived" ? " Archived." : ""}${own ? ` Details: ${page}` : ""}`
}

export function GET() {
  // The site made for someone else is about her, so it is left to its own page.
  const listed = projects.filter((p) => p.slug !== "littlerahbit")
  const text = `# ${profile.name} (${profile.alternateName})

> The personal site of ${profile.name}, known online as ${profile.alternateName}. ${profile.role} from ${profile.location.display}, behind ${ventures.filter((v) => v.current).map((v) => v.name).join(" and ")}.

The site is built as ${OS_NAME}, a small operating system in the browser. Every window is a real page with its own address, rendered on the server, so each page below can be read without JavaScript.

## Ventures

${ventures.map((v) => `- [${v.name}](${v.links[0].href}): ${v.role}, ${v.period}. ${v.summary} Details: ${pageUrl(`/ventures/${v.slug}`)}`).join("\n")}

## Projects

${listed.filter((p) => p.status !== "archived").map(project).join("\n")}

## Pages

${routes.filter((r) => r.index && !r.parent).map((r) => `- [${r.name}](${pageUrl(r.href)}): ${r.description}`).join("\n")}
- [Sitemap](${pageUrl("/sitemap.xml")}): Every page listed for search engines, with the date it last changed.

## Optional

${listed.filter((p) => p.status === "archived").map(project).join("\n")}
`
  return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
