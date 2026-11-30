import Link from "next/link"
import { Header } from "@/components/content"
import { EmailLink } from "@/components/email"
import { profile } from "@/content/profile"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/terms")

export default function Terms() {
  return (
    <AppWindow href="/terms">
      <article className="doc">
        <Header kicker="Last updated 29 November 2026" title="Terms" lede="The few rules for using this site." />
        <section aria-labelledby="t-site">
          <h2 id="t-site">The site</h2>
          <p>
            This is the personal site of {profile.name} ({profile.alternateName}). It is free to use and comes as it is, with
            no warranty. It may change, break or go offline at any time.
          </p>
        </section>
        <section aria-labelledby="t-data">
          <h2 id="t-data">Your files</h2>
          <p>
            Notes, drawings and scores are saved only in your browser and can be lost, for example when the browser&apos;s data
            is cleared. Keep your own copy of anything that matters. <Link href="/privacy" prefetch={false}>Privacy</Link> lists
            what is saved.
          </p>
        </section>
        <section aria-labelledby="t-use">
          <h2 id="t-use">Fair use</h2>
          <p>
            Do not attack or overload the site, or try to get into its admin area. If you find a security problem, report it as
            described in <a href="/.well-known/security.txt">security.txt</a>.
          </p>
        </section>
        <section aria-labelledby="t-others">
          <h2 id="t-others">Other sites and services</h2>
          <p>
            Linked sites, and services shown here such as Wikipedia, Spotify and GitHub, have their own terms. Their names and
            content belong to their owners.
          </p>
        </section>
        <section aria-labelledby="t-contact">
          <h2 id="t-contact">Contact</h2>
          <p>
            Questions about these terms: <EmailLink address={profile.email} />.
          </p>
        </section>
      </article>
    </AppWindow>
  )
}
