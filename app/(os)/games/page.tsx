import Link from "next/link"
import { Header } from "@/components/content"
import { games } from "@/content/games"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Icon } from "@/os/icons"

export const metadata = pageMetadata("/games")

export default function Games() {
  return (
    <AppWindow href="/games">
      <article className="doc doc-wide">
        <Header kicker={`${games.length} games`} title="Games" lede="Small games built into RejectOS. Every one plays with a keyboard or a touch screen." />
        <ul className="cards">
          {games.map((g) => (
            <li key={g.slug} className="card">
              <div className="card-top"><Icon name={g.icon} size={20} /><span className="chip">{g.kind === "arcade" ? "Arcade" : "Puzzle"}</span></div>
              <h3><Link href={`/games/${g.slug}`} className="card-link">{g.name}</Link></h3>
              <p>{g.summary}</p>
            </li>
          ))}
        </ul>
      </article>
    </AppWindow>
  )
}
