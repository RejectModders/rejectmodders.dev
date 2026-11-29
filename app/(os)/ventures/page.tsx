import Link from "next/link"
import { Header } from "@/components/content"
import { ventures } from "@/content/ventures"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Icon } from "@/os/icons"

export const metadata = pageMetadata("/ventures")

export default function Ventures() {
  return (
    <AppWindow href="/ventures">
      <article className="doc">
        <Header kicker="ventures" title="Ventures" lede="What I have started and run: two going now, one wrapped up." />
        <ul className="cards">
          {ventures.map((v) => (
            <li key={v.slug} className="card">
              <div className="card-top">
                <Icon name="building" size={20} />
                <span className={v.current ? "chip chip-accent chip-dot" : "chip"}>{v.current ? "Current" : "Former"}</span>
              </div>
              <h3>
                <Link href={`/ventures/${v.slug}`} className="card-link">{v.name}</Link>
              </h3>
              <p>{v.summary}</p>
              <ul className="chips">
                <li className="chip">{v.role}</li>
                <li className="chip">{v.period}</li>
              </ul>
            </li>
          ))}
        </ul>
      </article>
    </AppWindow>
  )
}
