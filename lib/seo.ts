import type { Metadata } from "next"
import { cardImage } from "./cards"
import { getRoute, type RouteEntry } from "./registry"
import { SITE_NAME } from "./site"

export const docTitle = (r: RouteEntry) => (r.href === "/" ? r.title : `${r.title} | ${SITE_NAME}`)

/** Title, description, canonical, social cards and robots for one URL. */
export function pageMetadata(href: string | RouteEntry): Metadata {
  const r = typeof href === "string" ? getRoute(href) : href
  const title = docTitle(r)
  const image = cardImage(r.href)
  return {
    title: { absolute: title },
    description: r.description,
    // One language, so English is also the default for everyone else.
    alternates: { canonical: r.href, languages: { en: r.href, "x-default": r.href } },
    robots: r.index ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description: r.description,
      url: r.href,
      type: "website",
      siteName: SITE_NAME,
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description: r.description, images: [image] },
  }
}
