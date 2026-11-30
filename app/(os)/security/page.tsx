import Link from "next/link"
import { Ext, Header } from "@/components/content"
import { EmailLink } from "@/components/email"
import { profile } from "@/content/profile"
import { csp, securityHeaders } from "@/lib/headers"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/security")

export default function Security() {
  const headers = securityHeaders(false)
  return (
    <AppWindow href="/security">
      <article className="doc doc-wide">
        <Header
          kicker="posture"
          title="Security posture"
          lede="What this site sends to protect you, read from the same list the server uses. It scans nothing; for scanning, use VulnRadar."
        />
        <section aria-labelledby="h-headers">
          <h2 id="h-headers">Response headers</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Header</th><th scope="col">Why</th></tr></thead>
              <tbody>
                {headers.map((h) => (
                  <tr key={h.key}>
                    <th scope="row"><span className="code">{h.key}</span></th>
                    <td>{h.why}{h.key !== "Content-Security-Policy" && <><br /><code className="code muted">{h.value}</code></>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <section aria-labelledby="h-csp">
          <h2 id="h-csp">Content security policy, line by line</h2>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th scope="col">Directive</th><th scope="col">Value</th><th scope="col">Why</th></tr></thead>
              <tbody>
                {csp(false).map((d) => (
                  <tr key={d.name}>
                    <th scope="row"><span className="code">{d.name}</span></th>
                    <td><code className="code">{d.value || "(on)"}</code></td>
                    <td>{d.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted" style={{ marginTop: 12 }}>
            One honest gap: scripts still allow inline code, which a stricter policy would not. That is the price of
            static pages on this framework, and it is on the list to tighten.
          </p>
        </section>
        <section aria-labelledby="h-report">
          <h2 id="h-report">Reporting a problem</h2>
          <p>
            Found a vulnerability on this site or anything I run? Email <EmailLink address={profile.email} />.
            Contact details and the policy are in <a href="/.well-known/security.txt">security.txt</a>. Please give me a chance to fix it
            before you publish.
          </p>
          <p>
            Want to check your own site? <Ext href="https://vulnradar.dev">Scan it with VulnRadar</Ext> or read about it under{" "}
            <Link href="/projects/vulnradar">Projects</Link>.
          </p>
        </section>
      </article>
    </AppWindow>
  )
}
