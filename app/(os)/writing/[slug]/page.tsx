import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"
import { Header } from "@/components/content"
import { JsonLd } from "@/components/json-ld"
import { shortDate } from "@/lib/dates"
import { PostBody } from "@/components/post-body"
import { publicPosts, summary } from "@/lib/gallery/posts"
import { blogPosting, breadcrumbs } from "@/lib/jsonld"
import { writingApp } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { SITE_NAME } from "@/lib/site"
import { Window } from "@/os/wm/window"

type Props = { params: Promise<{ slug: string }> }

const find = async (slug: string) => (await publicPosts()).find((p) => p.slug === slug)

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await find((await params).slug)
  if (!post) return {}
  const href = `/writing/${post.slug}`
  const base = pageMetadata({ ...writingApp, href, title: `${post.title} | Writing`, description: summary(post.body) })
  return { ...base, openGraph: { ...base.openGraph, type: "article", publishedTime: post.published!, modifiedTime: post.updated } }
}

export default async function PostPage({ params }: Props) {
  const post = await find((await params).slug)
  if (!post) notFound()
  const href = `/writing/${post.slug}`
  const meta = { href, app: "writing", name: post.title, path: `~/writing/${post.slug}`, docTitle: `${post.title} | Writing | ${SITE_NAME}`, icon: writingApp.icon, size: writingApp.size }
  return (
    <Window meta={meta} still>
      <article className="doc">
        <nav className="crumbs" aria-label="Breadcrumb">
          <span><Link href="/writing" prefetch={false}>Writing</Link></span>
          <span><span aria-hidden="true">/ </span><span aria-current="page">{post.title}</span></span>
        </nav>
        <Header kicker={shortDate(post.published!)} title={post.title} />
        <PostBody body={post.body} />
      </article>
      <JsonLd nodes={[breadcrumbs([["Writing", "/writing"], [post.title, href]]), blogPosting({ ...post, published: post.published!, description: summary(post.body) })]} />
    </Window>
  )
}
