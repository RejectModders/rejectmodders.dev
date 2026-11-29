import { notFound } from "next/navigation"
import { Crumbs } from "@/components/content"
import { games } from "@/content/games"
import { getGame } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

type Props = { params: Promise<{ slug: string }> }

export const dynamicParams = false

export function generateStaticParams() {
  return games.map((g) => ({ slug: g.slug }))
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  return getGame(slug) ? pageMetadata(`/games/${slug}`) : {}
}

export default async function GamePage({ params }: Props) {
  const { slug } = await params
  const g = getGame(slug)
  if (!g) notFound()
  const href = `/games/${g.slug}`
  return (
    <AppWindow href={href}>
      <article className="doc">
        <Crumbs href={href} />
        <header>
          <span className="kicker">Game</span>
          <h1>{g.name}</h1>
          <p className="lede">{g.summary}</p>
        </header>
        <div className="panel game-slot">
          <p>The playable board loads here. It is being rebuilt for this version of RejectOS.</p>
        </div>
        <section aria-labelledby="how">
          <h2 id="how">How to play</h2>
          <p>{g.howToPlay}</p>
        </section>
        <section aria-labelledby="controls">
          <h2 id="controls">Controls</h2>
          <dl className="facts">
            <div><dt>Keyboard</dt><dd>{g.keyboard}</dd></div>
            <div><dt>Touch</dt><dd>{g.touch}</dd></div>
          </dl>
        </section>
      </article>
    </AppWindow>
  )
}
