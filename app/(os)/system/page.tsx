import Link from "next/link"
import { Ext, Header } from "@/components/content"
import { profile } from "@/content/profile"
import { pageMetadata } from "@/lib/seo"
import { OS_NAME, OS_VERSION } from "@/lib/site"
import { AppWindow } from "@/os/app-window"
import { ComputerFacts, VersionUnlock } from "@/os/apps/about-computer"
import { Mark } from "@/os/icons"

export const metadata = pageMetadata("/system")

const commit = process.env.RJOS_COMMIT

export default function System() {
  return (
    <AppWindow href="/system">
      <article className="doc">
        <div className="row" style={{ gap: 16, marginBottom: 8 }}>
          <Mark size={48} className="sys-mark" />
          <Header kicker="/etc/os-release" title="About this computer" />
        </div>
        <dl className="facts">
          <div><dt>Name</dt><dd>{OS_NAME}</dd></div>
          <div><dt>Version</dt><dd><VersionUnlock version={OS_VERSION} /></dd></div>
          {commit && <div><dt>Build</dt><dd className="code">{commit}</dd></div>}
          <div><dt>Made by</dt><dd>{profile.name} ({profile.alternateName})</dd></div>
        </dl>
        <p>
          {OS_NAME} is this site: a small operating system in the browser. Every window is a real page with its own address,
          rendered on the server, so it works with a keyboard, a screen reader or no JavaScript at all.
        </p>
        <ul className="links" style={{ marginTop: 18 }}>
          <li><Ext href={`${profile.links.repo}/releases`} className="btn btn-primary">Release notes</Ext></li>
          <li><Ext href={profile.links.repo} className="btn">Source code</Ext></li>
        </ul>
        <p className="row" style={{ marginTop: 12 }}>
          <Link href="/privacy" prefetch={false}>Privacy</Link>
          <Link href="/terms" prefetch={false}>Terms</Link>
        </p>
        <section aria-labelledby="this">
          <h2 id="this">This computer</h2>
          <ComputerFacts />
        </section>
        <section aria-labelledby="credits">
          <h2 id="credits">Credits</h2>
          <ul className="bullets">
            <li>
              Icons: <Ext href="https://github.com/halfmage/pixelarticons">Pixelarticons</Ext> by Gerrit Halfmann, MIT licence,
              plus icons drawn on the same grid for {OS_NAME}. <a href="/CREDITS.md">Full credits</a>.
            </li>
            <li>Type: JetBrains Mono and IBM Plex Sans, both under the SIL Open Font License.</li>
            <li>Built with Next.js and React.</li>
          </ul>
        </section>
      </article>
    </AppWindow>
  )
}
