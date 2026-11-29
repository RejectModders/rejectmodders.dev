import { notFound } from "next/navigation"
import { Crumbs, Ext, ProjectCard } from "@/components/content"
import { projects } from "@/content/projects"
import { ventures } from "@/content/ventures"
import { getVenture } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

type Props = { params: Promise<{ slug: string }> }

export const dynamicParams = false

export function generateStaticParams() {
  return ventures.map((v) => ({ slug: v.slug }))
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return getVenture(slug) ? pageMetadata(`/ventures/${slug}`) : {}
}

export default async function VenturePage({ params }: Props) {
  const { slug } = await params
  const v = getVenture(slug)
  if (!v) notFound()
  const href = `/ventures/${v.slug}`
  const work = projects.filter((p) => p.venture === v.slug)
  return (
    <AppWindow href={href}>
      <article className="doc">
        <Crumbs href={href} />
        <header>
          <span className="kicker">{v.current ? "Current" : "Former"}</span>
          <h1>{v.name}</h1>
          <p className="lede">{v.summary}</p>
        </header>
        <dl className="facts">
          <div><dt>Role</dt><dd>{v.role}</dd></div>
          <div><dt>When</dt><dd>{v.period}</dd></div>
        </dl>
        {v.description.map((d) => (
          <p key={d}>{d}</p>
        ))}
        <ul className="links" style={{ marginTop: 20 }}>
          {v.links.map((l, i) => (
            <li key={l.href}><Ext href={l.href} className={i === 0 ? "btn btn-primary" : "btn"}>{l.label}</Ext></li>
          ))}
        </ul>
        {work.length > 0 && (
          <section aria-labelledby="work">
            <h2 id="work">Projects</h2>
            <ul className="cards">
              {work.map((p) => (
                <ProjectCard key={p.slug} p={p} />
              ))}
            </ul>
          </section>
        )}
      </article>
    </AppWindow>
  )
}
