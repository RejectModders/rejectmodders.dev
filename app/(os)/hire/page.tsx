import Link from "next/link"
import { Header } from "@/components/content"
import { EmailLink } from "@/components/email"
import { hire } from "@/content/hire"
import { profile } from "@/content/profile"
import { siteSettings } from "@/lib/gallery/settings"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/hire")

export default async function Hire() {
  const status = await siteSettings()
  return (
    <AppWindow href="/hire">
      <article className="doc">
        <Header kicker={status.open ? hire.status : status.label} title="Hire me" lede={hire.summary} />
        {status.line && <p><strong>{status.line}</strong></p>}
        <section aria-labelledby="roles">
          <h2 id="roles">What I can do for you</h2>
          <ul className="bullets">
            {hire.roles.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </section>
        <section aria-labelledby="proof">
          <h2 id="proof">What I have done</h2>
          <ul className="bullets">
            {hire.strengths.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </section>
        <section aria-labelledby="reach">
          <h2 id="reach">Next step</h2>
          <p>{hire.howToReach}</p>
          <p className="row" style={{ marginTop: 16 }}>
            <EmailLink address={profile.email} label={`Email ${profile.email}`} className="btn btn-primary" />
            <Link href="/resume" className="btn">Read the resume</Link>
          </p>
        </section>
      </article>
    </AppWindow>
  )
}
