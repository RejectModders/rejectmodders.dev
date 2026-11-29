import { Ext, Header, Initials } from "@/components/content"
import { profile } from "@/content/profile"
import { friends } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/friends")

const handle = (url: string) => url.replace(/\/$/, "").split("/").pop()

export default function Friends() {
  const partner = friends.find((f) => f.isGF)
  return (
    <AppWindow href="/friends">
      <article className="doc doc-wide">
        <Header
          kicker={`${friends.length} people`}
          title="Friends"
          lede="The people who actually matter. Anyone who knows me can add themselves with a pull request."
        />
        {partner && (
          <section className="partner" aria-labelledby="partner">
            {partner.avatar && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={partner.avatar} alt="" width={96} height={96} />
            )}
            <div>
              <span className="kicker">My girlfriend</span>
              <h2 id="partner" className="partner-name">{partner.name}</h2>
              {partner.website && (
                <Ext href={partner.website} className="btn btn-primary">Visit {new URL(partner.website).host}</Ext>
              )}
            </div>
          </section>
        )}
        <ul className="cards">
          {friends.filter((f) => f !== partner).map((f) => {
            const avatar = f.avatar ?? (f.github ? `https://avatars.githubusercontent.com/${handle(f.github)}?size=96` : null)
            const links = [
              f.github && { label: "GitHub", href: f.github },
              f.website && { label: new URL(f.website).host, href: f.website },
              f.youtube && { label: "YouTube", href: f.youtube },
              f.twitter && { label: "X", href: f.twitter },
            ].filter((l): l is { label: string; href: string } => Boolean(l))
            return (
              <li key={f.name} className="card">
                <div className="person">
                  {avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="avatar" src={avatar} alt="" width={48} height={48} loading="lazy" />
                  ) : (
                    <Initials name={f.name} />
                  )}
                  <h3>{f.name}</h3>
                </div>
                {links.length > 0 && (
                  <ul className="links" aria-label={`${f.name} elsewhere`}>
                    {links.map((l) => (
                      <li key={l.href}><Ext href={l.href}>{l.label}</Ext></li>
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
        <p className="muted" style={{ marginTop: 20 }}>
          Want to be on here? Add yourself to content/friends.json in <Ext href={profile.links.repo}>the site repository</Ext> and open a pull request.
        </p>
      </article>
    </AppWindow>
  )
}
