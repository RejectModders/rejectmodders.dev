import { Header, ProjectCard } from "@/components/content"
import { categoryLabels, projects } from "@/content/projects"
import type { ProjectCategory } from "@/content/schema"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/projects")

const order: ProjectCategory[] = ["security", "discord", "games", "web"]

export default function Projects() {
  return (
    <AppWindow href="/projects">
      <article className="doc doc-wide">
        <Header
          kicker={`${projects.length} projects`}
          title="Projects"
          lede="Security tools, Discord tooling, a couple of games and this site. Open one for the story, the stack and the links."
        />
        {order.map((c) => {
          const list = projects.filter((p) => p.category === c)
          return (
            <section key={c} aria-labelledby={`cat-${c}`}>
              <h2 id={`cat-${c}`}>{categoryLabels[c]}</h2>
              <ul className="cards">
                {list.map((p) => (
                  <ProjectCard key={p.slug} p={p} />
                ))}
              </ul>
            </section>
          )
        })}
      </article>
    </AppWindow>
  )
}
