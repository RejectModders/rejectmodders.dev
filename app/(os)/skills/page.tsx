import Link from "next/link"
import { Header } from "@/components/content"
import { levelLabels, skillGroups } from "@/content/skills"
import { getProject } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/skills")

export default function Skills() {
  return (
    <AppWindow href="/skills">
      <article className="doc">
        <Header kicker="skills.md" title="Skills" lede="What I use, how much I use it, and where you can see it in use." />
        {skillGroups.map((g) => (
          <section key={g.title} aria-labelledby={`g-${g.title}`}>
            <h2 id={`g-${g.title}`}>{g.title}</h2>
            <p className="muted" style={{ marginBottom: 10 }}>{g.summary}</p>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th scope="col">Skill</th><th scope="col">Seen in</th></tr>
                </thead>
                <tbody>
                  {g.skills.map((s) => (
                    <tr key={s.name}>
                      <th scope="row">
                        {s.name}
                        {s.level && <> <span className="chip">{levelLabels[s.level]}</span></>}
                      </th>
                      <td>
                        {s.evidence?.length
                          ? s.evidence.map((slug, i) => (
                              <span key={slug}>
                                {i > 0 && ", "}
                                <Link href={`/projects/${slug}`}>{getProject(slug)?.name}</Link>
                              </span>
                            ))
                          : <span className="muted">Day to day work</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </article>
    </AppWindow>
  )
}
