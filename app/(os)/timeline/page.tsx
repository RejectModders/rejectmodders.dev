import Link from "next/link"
import { Header } from "@/components/content"
import { timeline } from "@/content/timeline"
import { findRoute } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/timeline")

export default function Timeline() {
  return (
    <AppWindow href="/timeline">
      <article className="doc">
        <Header kicker="timeline.md" title="Timeline" lede="From the first line of Python to running two companies." />
        <ol className="timeline">
          {timeline.map((t) => (
            <li key={t.period}>
              <span className="when">{t.period}</span>
              <h2>{t.title}</h2>
              <p>{t.body}</p>
              {t.href && (
                <p style={{ marginTop: 4 }}>
                  <Link href={t.href}>Open {findRoute(t.href)?.name}</Link>
                </p>
              )}
            </li>
          ))}
        </ol>
      </article>
    </AppWindow>
  )
}
