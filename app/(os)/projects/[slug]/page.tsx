import Link from "next/link"
import { notFound } from "next/navigation"
import { Crumbs, Ext, ProjectCard, StatusChip } from "@/components/content"
import { categoryLabels, projects } from "@/content/projects"
import { getProject, getVenture } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

type Props = { params: Promise<{ slug: string }> }

export const dynamicParams = false

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }))
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return getProject(slug) ? pageMetadata(`/projects/${slug}`) : {}
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params
  const p = getProject(slug)
  if (!p) notFound()
  const venture = p.venture ? getVenture(p.venture) : undefined
  const related = projects.filter((x) => x.slug !== p.slug && (x.venture ? x.venture === p.venture : x.category === p.category))
  const href = `/projects/${p.slug}`

  return (
    <AppWindow href={href}>
      <article className="doc">
        <Crumbs href={href} />
        <header>
          <span className="kicker">{categoryLabels[p.category]}</span>
          <h1>{p.name}</h1>
          <p className="lede">{p.summary}</p>
        </header>

        <ul className="links" hidden={!p.links.live && !p.links.repo && !p.links.docs && !p.packages}>
          {p.links.live && <li><Ext href={p.links.live} className="btn btn-primary">Open {new URL(p.links.live).host}</Ext></li>}
          {p.links.repo && <li><Ext href={p.links.repo} className="btn">Source code</Ext></li>}
          {p.links.docs && <li><Ext href={p.links.docs} className="btn">Documentation</Ext></li>}
          {p.packages?.map((pkg) => (
            <li key={pkg.href}><Ext href={pkg.href} className="btn">{pkg.registry}: {pkg.name}</Ext></li>
          ))}
        </ul>

        <dl className="facts">
          <div><dt>Status</dt><dd><StatusChip status={p.status} /></dd></div>
          <div><dt>Started</dt><dd>{p.started}</dd></div>
          <div><dt>Built with</dt><dd>{p.languages.join(", ")}</dd></div>
          {p.license && <div><dt>Licence</dt><dd>{p.license}</dd></div>}
          {venture && <div><dt>Part of</dt><dd><Link href={`/ventures/${venture.slug}`}>{venture.name}</Link></dd></div>}
          {p.packages?.map((pkg) => (
            <div key={pkg.name + pkg.registry}><dt>{pkg.registry}</dt><dd>{pkg.name} {pkg.version}</dd></div>
          ))}
        </dl>

        <section aria-labelledby="story">
          <h2 id="story">The story</h2>
          {p.description.map((d) => (
            <p key={d}>{d}</p>
          ))}
        </section>

        <section aria-labelledby="highlights">
          <h2 id="highlights">Highlights</h2>
          <ul className="bullets">
            {p.highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </section>

        {related.length > 0 && (
          <section aria-labelledby="related">
            <h2 id="related">{venture ? `More from ${venture.name}` : "Related"}</h2>
            <ul className="cards">
              {related.map((r) => (
                <ProjectCard key={r.slug} p={r} />
              ))}
            </ul>
          </section>
        )}
      </article>
    </AppWindow>
  )
}
