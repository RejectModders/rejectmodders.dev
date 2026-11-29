import Link from "next/link"
import { Ext, Go, Header, Socials } from "@/components/content"
import { profile } from "@/content/profile"
import { resume } from "@/content/resume"
import { offTheClock, siteSettings } from "@/lib/gallery/settings"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/about")

export default async function About() {
  const { numbers } = profile
  const s = await siteSettings()
  return (
    <AppWindow href="/about">
      <article className="doc">
        <Header kicker="about.md" title="About" lede={`${profile.role} from ${profile.location.display}.`} />
        <dl className="facts">
          <div><dt>Name</dt><dd>{profile.name}</dd></div>
          <div><dt>Online</dt><dd>{profile.alternateName}</dd></div>
          <div><dt>Based in</dt><dd>{profile.location.display}</dd></div>
          <div><dt>Open to</dt><dd>{s.open ? "IT, web, support and operations" : s.label}</dd></div>
          {s.line && <div><dt>Status</dt><dd>{s.line}</dd></div>}
        </dl>
        {profile.bio.map((p) => (
          <p key={p}>{p}</p>
        ))}

        <section aria-labelledby="now">
          <h2 id="now">Right now</h2>
          <ul className="bullets">
            {s.now.map((n) => (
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

        <section aria-labelledby="off">
          <h2 id="off">Off the clock</h2>
          <ul className="cards">
            {offTheClock(s.playlist.name).map((o) => (
              <li key={o.title} className="card">
                <h3>{o.title}</h3>
                <p>{o.body}</p>
                {o.link && <Go href={o.link.href} className="card-more">{o.link.label}</Go>}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="numbers">
          <h2 id="numbers">By the numbers</h2>
          <p>
            As of {numbers.asOf}: {numbers.codingHours} hours of coding tracked by <Ext href={profile.links.wakatime}>WakaTime</Ext>,
            all time, and {numbers.contributions} contributions on <Ext href={profile.links.github}>GitHub</Ext> in the past year.
          </p>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Hours of coding tracked per language, all time, as of {numbers.asOf}</caption>
              <thead>
                <tr><th scope="col">Language</th><th scope="col">Hours</th></tr>
              </thead>
              <tbody>
                {numbers.languageHours.map((l) => (
                  <tr key={l.name}><td>{l.name}</td><td>{l.hours}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="education">
          <h2 id="education">Education and certificates</h2>
          <ul className="bullets">
            {resume.education.map((e) => (
              <li key={e.title}>
                <strong>{e.title}</strong>{e.org && `, ${e.org}`}, {e.period}
              </li>
            ))}
            {resume.certifications.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="elsewhere">
          <h2 id="elsewhere">Elsewhere</h2>
          <Socials />
          <p style={{ marginTop: 16 }}>
            <Link href="/contact" className="btn btn-primary">Contact</Link>
          </p>
        </section>
      </article>
    </AppWindow>
  )
}
