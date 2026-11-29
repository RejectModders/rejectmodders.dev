import Link from "next/link"
import { notFound } from "next/navigation"
import { Header } from "@/components/content"
import { JsonLd } from "@/components/json-ld"
import { shortDate } from "@/lib/dates"
import { publicPosts, summary } from "@/lib/gallery/posts"
import { breadcrumbs } from "@/lib/jsonld"
import { writingApp } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { winMeta } from "@/os/app-window"
import { Window } from "@/os/wm/window"

export const metadata = pageMetadata(writingApp)


export default async function Writing() {
  const posts = await publicPosts()
  // Like the desktop icon, the app only exists while something is published.
  if (!posts.length) notFound()
  return (
    <Window meta={winMeta(writingApp)} still>
      <article className="doc">
        <Header kicker="~/writing" title="Writing" />
        <ul className="cards">
          {posts.map((p) => (
            <li key={p.id} className="card">
              <h2 style={{ fontSize: 18 }}><Link href={`/writing/${p.slug}`} prefetch={false}>{p.title}</Link></h2>
              <p className="muted"><time dateTime={p.published!}>{shortDate(p.published!)}</time></p>
              <p>{summary(p.body)}</p>
            </li>
          ))}
        </ul>
      </article>
      <JsonLd nodes={[breadcrumbs([["Writing", "/writing"]])]} />
    </Window>
  )
}

