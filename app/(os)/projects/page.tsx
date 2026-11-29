import { Header, ProjectList } from "@/components/content"
import { projects } from "@/content/projects"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/projects")

export default function Projects() {
  return (
    <AppWindow href="/projects">
      <article className="doc doc-wide">
        <Header
          kicker={`${projects.length} projects`}
          title="Projects"
          lede="Security tools, hosting, web work, Discord tooling and a game. Open one for the story, the stack and the links."
        />
        <ProjectList />
      </article>
    </AppWindow>
  )
}
