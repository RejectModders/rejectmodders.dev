// The resume as a document viewer: a toolbar over a sheet of paper. Used by
// the Resume app and the Browser. Printing gives a plain black on white page,
// which is also how a PDF copy is saved.
import type { ReactNode } from "react"
import { EmailLink } from "@/components/email"
import { profile } from "@/content/profile"
import { resume } from "@/content/resume"
import type { ResumeEntry } from "@/content/schema"
import { skillGroups } from "@/content/skills"
import { PrintButton } from "@/os/apps/print-button"
import { Icon } from "@/os/icons"
import { Ext } from "./content"

const bare = (url: string) => url.replace(/^https:\/\/(www\.)?/, "")

function Entries({ items, level: H }: { items: ResumeEntry[]; level: "h3" | "h4" }) {
  return items.map((e) => (
    <div className="paper-entry" key={e.title}>
      <div className="paper-row">
        <H>{e.title}</H>
        {e.period && <span className="paper-when">{e.period}</span>}
      </div>
      {(e.org || e.href) && (
        <p className="paper-org">
          {e.org}
          {e.org && e.href && ", "}
          {e.href && <Ext href={e.href}>{bare(e.href)}</Ext>}
        </p>
      )}
      {e.bullets && (
        <ul>
          {e.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
    </div>
  ))
}

export function ResumeDocument({ heading: Title = "h1" }: { heading?: "h1" | "h2" }) {
  const Part = Title === "h1" ? "h2" : "h3"
  const Entry = Title === "h1" ? "h3" : "h4"
  const section = (title: string, body: ReactNode) => (
    <section>
      <Part className="paper-part">{title}</Part>
      {body}
    </section>
  )
  return (
    <div className="viewer">
      <div className="viewer-bar no-print">
        <span className="viewer-name">
          <Icon name="document" size={16} /> Resume, {profile.name}
        </span>
        <PrintButton />
      </div>
      <article className="paper">
        <header className="paper-head">
          <Title className="paper-title">{profile.name}</Title>
          <p className="paper-headline">{resume.headline}</p>
          <ul className="paper-contact">
            <li>{profile.location.display}</li>
            <li><EmailLink address={profile.email} /></li>
            <li><a href={profile.links.site}>{bare(profile.links.site)}</a></li>
            <li><Ext href={profile.links.github}>{bare(profile.links.github)}</Ext></li>
          </ul>
        </header>
        {section("Summary", <p>{resume.summary}</p>)}
        {section(
          "Technical skills",
          <dl className="paper-skills">
            {skillGroups.map((g) => (
              <div key={g.title}>
                <dt>{g.title}</dt>
                <dd>{g.skills.map((s) => s.name).join(", ")}</dd>
              </div>
            ))}
          </dl>,
        )}
        {section("Experience", <Entries items={resume.experience} level={Entry} />)}
        {section("Web development and projects", <Entries items={resume.projects} level={Entry} />)}
        {section("Education", <Entries items={resume.education} level={Entry} />)}
        {section("Certifications and licenses", <p>{resume.certifications.join(", ")}</p>)}
      </article>
    </div>
  )
}
