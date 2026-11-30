import Link from "next/link"
import { Ext, Header } from "@/components/content"
import { EmailLink } from "@/components/email"
import { profile } from "@/content/profile"
import { analyticsToken } from "@/lib/analytics"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

// Every statement here describes what the code does. A change to storage,
// logging or a request to another host belongs on this page too.
export const metadata = pageMetadata("/privacy")

export default function Privacy() {
  const analytics = Boolean(analyticsToken())
  return (
    <AppWindow href="/privacy">
      <article className="doc">
        <Header kicker="Last updated 29 November 2026" title="Privacy" lede="What this site keeps, what it sends and to whom." />
        <section aria-labelledby="p-browser">
          <h2 id="p-browser">Kept in your browser</h2>
          <p>
            RejectOS saves your settings, window layout, icon positions, terminal history, notes, drawings, wallpaper, trash,
            game scores and a few small markers (such as whether the welcome notice or the current announcement has been shown) in your browser&apos;s local
            and session storage. The site does not send them to its server. <Link href="/settings" prefetch={false}>Settings</Link>,
            under Storage, can erase them, and so can clearing this site&apos;s data in your browser.
          </p>
          <p>The only cookies this site sets are for its owner, after a sign in to the admin area.</p>
        </section>
        <section aria-labelledby="p-others">
          <h2 id="p-others">Requests to other services</h2>
          <p>
            Your browser contacts these directly, so they see your IP address and handle it under their own policies.
          </p>
          <ul className="bullets">
            <li><strong>GitHub:</strong> opening <Link href="/friends" prefetch={false}>Friends</Link> loads some avatars from GitHub.</li>
            <li><strong>Wikipedia:</strong> only when you search or read an article in the Browser app. The request carries no cookies and no referrer.</li>
            <li><strong>Spotify:</strong> its player loads only when the Music app is opened, and it may set its own cookies.</li>
            {analytics && <li><strong>Cloudflare Web Analytics:</strong> pages load its script, which reports visits and loading speed to Cloudflare.</li>}
          </ul>
          <p>Links to other sites, including a web search on DuckDuckGo, go there only when you follow them.</p>
        </section>
        <section aria-labelledby="p-server">
          <h2 id="p-server">What the server logs</h2>
          <ul className="bullets">
            <li>
              Attempts to sign in to the owner&apos;s admin area: the time, the outcome and the IP address they came from (for IPv6,
              the address block). The latest 50 are also kept in the server&apos;s memory, and shown only to the owner in the admin
              area, until the server restarts.
            </li>
            <li>
              Reports a browser sends when the site&apos;s security policy blocks something: the page, the rule and the blocked
              address.
            </li>
          </ul>
          <p>
            The site&apos;s own code does not log ordinary page visits. The hosting and network services that carry its traffic
            receive your IP address and may keep their own records.
          </p>
        </section>
        <section aria-labelledby="p-analytics">
          <h2 id="p-analytics">Analytics and advertising</h2>
          {analytics ? (
            <p>
              This site counts visits with Cloudflare Web Analytics. Cloudflare says it uses no cookies or local storage for
              this and does not fingerprint visitors (<Ext href="https://www.cloudflare.com/web-analytics/">their description</Ext>).
              There is no advertising.
            </p>
          ) : (
            <p>This site includes no analytics, advertising or tracking scripts.</p>
          )}
        </section>
        <section aria-labelledby="p-contact">
          <h2 id="p-contact">Contact</h2>
          <p>
            Questions about this page: <EmailLink address={profile.email} />. How the site protects its
            visitors is explained in <Link href="/security" prefetch={false}>Security posture</Link>, and the source is in{" "}
            <Ext href={profile.links.repo}>the site repository</Ext>.
          </p>
        </section>
      </article>
    </AppWindow>
  )
}
