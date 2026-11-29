import { Ext, Header } from "@/components/content"
import { contributions } from "@/content/contributions"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/open-source")

const date = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })

export default function OpenSource() {
  const total = contributions.reduce((n, c) => n + c.pulls.length, 0)
  return (
    <AppWindow href="/open-source">
      <article className="doc">
        <Header
          kicker={`${total} merged pull requests`}
          title="Open source"
          lede="Changes I have had merged into projects outside my own accounts and organisations. My own work is in Projects."
        />
        {contributions.map((c) => (
          <section key={c.repo} aria-labelledby={`r-${c.repo}`}>
            <h2 id={`r-${c.repo}`}>{c.repo}</h2>
            <p className="muted" style={{ marginBottom: 10 }}>
              {c.summary} <Ext href={c.href}>Repository</Ext>
            </p>
            <ul className="bullets">
              {c.pulls.map((p) => (
                <li key={p.href}>
                  <Ext href={p.href}>{p.title}</Ext> <span className="muted">merged {date(p.merged)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </article>
    </AppWindow>
  )
}
