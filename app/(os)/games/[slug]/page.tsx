import { notFound } from "next/navigation"
import { Crumbs } from "@/components/content"
import { games } from "@/content/games"
import { getGame } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Lazy } from "@/os/apps/lazy"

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
      <article className="app-page">
        <header className="app-head">
          <Crumbs href={href} />
          <h1>{g.name}</h1>
          <p>{g.summary}</p>
        </header>
        <Lazy name={g.slug} />
        <details className="app-help">
          <summary>How to play and controls</summary>
          <p>{g.howToPlay}</p>
          <dl className="facts">
            <div><dt>Keyboard</dt><dd>{g.keyboard}</dd></div>
            <div><dt>Touch</dt><dd>{g.touch}</dd></div>
          </dl>
        </details>
      </article>
    </AppWindow>
  )
}
