import { Header } from "@/components/content"
import { contributions } from "@/content/contributions"
import { profile } from "@/content/profile"
import { projects } from "@/content/projects"
import { resume } from "@/content/resume"
import { levelLabels, skillGroups } from "@/content/skills"
import { ventures } from "@/content/ventures"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { PrintButton } from "@/os/apps/print-button"

export const metadata = pageMetadata("/resume")

export default function Resume() {
  const shown = projects.filter((p) => p.status !== "archived" || p.slug === "zero-trace")
  return (
    <AppWindow href="/resume">
      <article className="doc">
        <Header kicker="resume" title={`${profile.name} (${profile.alternateName})`} lede={resume.headline} />
        <p className="row no-print" style={{ marginBottom: 8 }}>
          <PrintButton />
        </p>
        <p>
          {profile.location.display}. <a href={`mailto:${profile.email}`}>{profile.email}</a>. {profile.links.site.replace("https://", "")}.{" "}
          {profile.links.github.replace("https://", "")}.
        </p>

        <section aria-labelledby="r-summary">
          <h2 id="r-summary">Summary</h2>
          <p>{resume.summary}</p>
        </section>

        <section aria-labelledby="r-exp">
          <h2 id="r-exp">Experience</h2>
          {ventures.map((v) => (
            <div key={v.slug} style={{ marginBottom: 16 }}>
              <h3>{v.role}, {v.name}</h3>
              <p className="muted">{v.period}</p>
              <p>{v.description[0]}</p>
            </div>
          ))}
        </section>

        <section aria-labelledby="r-proj">
          <h2 id="r-proj">Projects</h2>
          <ul className="bullets">
            {shown.map((p) => (
              <li key={p.slug}>
                <strong>{p.name}</strong> ({p.languages.join(", ")}). {p.summary}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="r-skills">
          <h2 id="r-skills">Skills</h2>
          <ul className="bullets">
            {skillGroups.map((g) => (
              <li key={g.title}>
                <strong>{g.title}:</strong>{" "}
                {g.skills.map((s) => (s.level ? `${s.name} (${levelLabels[s.level].toLowerCase()})` : s.name)).join(", ")}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="r-oss">
          <h2 id="r-oss">Open source</h2>
          <p>Merged pull requests to {contributions.map((c) => c.repo).join(", ")}.</p>
        </section>
      </article>
    </AppWindow>
  )
}
