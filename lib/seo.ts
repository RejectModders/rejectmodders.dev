import type { Metadata } from "next"
import { getRoute, type RouteEntry } from "./registry"
import { SITE_NAME } from "./site"

export const docTitle = (r: RouteEntry) => (r.href === "/" ? r.title : `${r.title} | ${SITE_NAME}`)

/** Title, description, canonical, social cards and robots for one URL. */
export function pageMetadata(href: string): Metadata {
  const r = getRoute(href)
  const title = docTitle(r)
  return {
    title: { absolute: title },
    description: r.description,
    alternates: { canonical: r.href },
    robots: r.index ? undefined : { index: false, follow: true },
    openGraph: {
      title,
      description: r.description,
      url: r.href,
      type: "website",
      siteName: SITE_NAME,
      images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "RejectModders" }],
    },
    twitter: { card: "summary_large_image", title, description: r.description, images: ["/og-image.jpg"] },
  }
}
