import Link from "next/link"
import { Ext, Go, Header } from "@/components/content"
import { profile } from "@/content/profile"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/about")

export default function About() {
  return (
    <AppWindow href="/about">
      <article className="doc">
        <Header kicker="about.md" title="About" lede={`${profile.role} from ${profile.location.display}.`} />
        <dl className="facts">
          <div><dt>Name</dt><dd>{profile.name}</dd></div>
          <div><dt>Online</dt><dd>{profile.alternateName}</dd></div>
          <div><dt>Based in</dt><dd>{profile.location.display}</dd></div>
          <div><dt>Coding since</dt><dd>{profile.startedCoding}</dd></div>
        </dl>
        {profile.bio.map((p) => (
          <p key={p}>{p}</p>
        ))}

        <section aria-labelledby="now">
          <h2 id="now">Right now</h2>
          <ul className="bullets">
            {profile.now.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="focus">
          <h2 id="focus">What I work on</h2>
          <ul className="cards">
            {profile.focus.map((f) => (
              <li key={f.title} className="card">
                <h3>{f.title}</h3>
                <p>{f.body}</p>
                <Go href={f.link.href} className="card-more">{f.link.label}</Go>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="langs">
          <h2 id="langs">Languages</h2>
          <ul className="chips">
            {profile.languages.map((l) => (
              <li key={l} className="chip">{l}</li>
            ))}
          </ul>
          <p style={{ marginTop: 14 }}>
            The full picture, with the projects behind each one, is in <Link href="/skills">Skills</Link>. How I got here is
            in the <Link href="/timeline">Timeline</Link>.
          </p>
        </section>

        <section aria-labelledby="elsewhere">
          <h2 id="elsewhere">Elsewhere</h2>
          <ul className="links">
            <li><Ext href={profile.links.github} className="btn">GitHub</Ext></li>
            <li><Ext href={profile.links.discord} className="btn">Discord</Ext></li>
            <li><Ext href={profile.links.wakatime} className="btn">WakaTime</Ext></li>
            <li><Link href="/contact" className="btn btn-primary">Contact</Link></li>
          </ul>
        </section>
      </article>
    </AppWindow>
  )
}
