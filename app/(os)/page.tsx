import Link from "next/link"
import { Ext, ProjectCard } from "@/components/content"
import { profile } from "@/content/profile"
import { projects } from "@/content/projects"
import { siteSettings } from "@/lib/gallery/settings"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/")

export default async function Home() {
  const status = await siteSettings()
  const featured = projects.filter((p) => p.featured)
  return (
    <AppWindow href="/">
      <article className="doc">
        <div className="home-id">
          {/* Plain img: next/image's optimizer is turned off on this site. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/avatar.png" alt="" width={76} height={76} />
          <h1 className="home-name">
            {profile.name}
            <span className="alt"><span className="nw">also known as</span> <span className="nw">{profile.alternateName}</span></span>
          </h1>
        </div>
        <p className="row">
          <span className="chip chip-accent chip-dot">{status.label}</span>
          <span className="chip">{profile.role}</span>
          <span className="chip">{profile.location.display}</span>
        </p>
        {status.line && <p className="muted" style={{ marginTop: 10 }}>{status.line}</p>}
        <p className="lede" style={{ marginTop: 16 }}>
          {profile.tagline} Founder of <Link href="/ventures/wslatl">WSLATL LLC</Link> and creator of{" "}
          <Link href="/ventures/vulnradar">VulnRadar</Link>.
        </p>
        <p className="row home-actions">
          <Link href="/resume" className="btn btn-primary">Resume</Link>
          <Link href="/contact" className="btn">Contact</Link>
          <Link href="/about" className="btn home-more">About me</Link>
        </p>

        <section className="home-featured" aria-labelledby="featured">
          <h2 id="featured">Featured projects</h2>
          <ul className="cards">
            {featured.map((p) => (
              <ProjectCard key={p.slug} p={p} />
            ))}
          </ul>
          <p className="muted" style={{ marginTop: 18, fontSize: 14 }}>
            Every icon on the desktop is an app with its own address. Press <kbd>Ctrl K</kbd> to search them, or{" "}
            <Ext href={profile.links.github}>see everything on GitHub</Ext>.
          </p>
        </section>
      </article>
    </AppWindow>
  )
}
