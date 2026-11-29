// Small building blocks shared by the app pages. Server components only.
import Link from "next/link"
import type { ReactNode } from "react"
import { profile } from "@/content/profile"
import { categoryLabels, projects } from "@/content/projects"
import type { Project, ProjectCategory, ProjectStatus } from "@/content/schema"
import { findRoute } from "@/lib/registry"
import { Icon } from "@/os/icons"

export function Ext({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

/** Internal or external, picked by the href. */
export function Go({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  if (href.startsWith("/")) return <Link href={href} className={className}>{children}</Link>
  return <Ext href={href} className={className}>{children}</Ext>
}

export function Crumbs({ href }: { href: string }) {
  const trail: { href: string; name: string }[] = []
  let r = findRoute(href)
  while (r) {
    trail.unshift({ href: r.href, name: r.name })
    r = r.parent ? findRoute(r.parent) : undefined
  }
  return (
    <nav aria-label="Breadcrumb" className="crumbs">
      {trail.map((t, i) => (
        <span key={t.href}>
          {i > 0 && <span aria-hidden="true">/ </span>}
          {i < trail.length - 1 ? <Link href={t.href}>{t.name}</Link> : <span aria-current="page">{t.name}</span>}
        </span>
      ))}
    </nav>
  )
}

export function Header({ kicker, title, lede }: { kicker: string; title: string; lede?: ReactNode }) {
  return (
    <header>
      <span className="kicker">{kicker}</span>
      <h1>{title}</h1>
      {lede && <p className="lede">{lede}</p>}
    </header>
  )
}

const statusLabel: Record<ProjectStatus, string> = {
  active: "Active",
  released: "Released",
  maintained: "Stable",
  archived: "Archived",
}

export function StatusChip({ status }: { status: ProjectStatus }) {
  return <span className={status === "archived" ? "chip" : "chip chip-accent chip-dot"}>{statusLabel[status]}</span>
}

const categoryIcons = { security: "shield", hosting: "server", web: "globe", discord: "users", games: "gamepad" } as const

export function ProjectCard({ p }: { p: Project }) {
  return (
    <li className="card">
      <div className="card-top">
        <Icon name={categoryIcons[p.category]} size={20} />
        <StatusChip status={p.status} />
      </div>
      <h3>
        <Link href={`/projects/${p.slug}`} className="card-link">{p.name}</Link>
      </h3>
      <p>{p.summary}</p>
      <ul className="chips" aria-label="Built with">
        {p.languages.map((l) => (
          <li key={l} className="chip">{l}</li>
        ))}
      </ul>
    </li>
  )
}

const order: ProjectCategory[] = ["security", "hosting", "web", "discord", "games"]

/** Every project, grouped. */
export function ProjectList() {
  return order.map((c) => (
    <section key={c} aria-labelledby={`cat-${c}`}>
      <h2 id={`cat-${c}`}>{categoryLabels[c]}</h2>
      <ul className="cards">
        {projects.filter((p) => p.category === c).map((p) => (
          <ProjectCard key={p.slug} p={p} />
        ))}
      </ul>
    </section>
  ))
}

/** Every place to find me, with the story beside the ones that have one. */
export function Socials() {
  return (
    <ul className="socials">
      {profile.socials.map((s) => (
        <li key={s.href}>
          <Ext href={s.href} className="btn">{s.label}</Ext>
          <p className="muted">{s.note ?? s.handle}</p>
        </li>
      ))}
    </ul>
  )
}

export function Initials({ name }: { name: string }) {
  return <span className="avatar" aria-hidden="true">{name.replace(/[^a-z0-9]/gi, "").slice(0, 2).toUpperCase() || "?"}</span>
}
