import type { MetadataRoute } from "next"
import { routes } from "@/lib/registry"
import { SITE_URL } from "@/lib/site"

export default function sitemap(): MetadataRoute.Sitemap {
  return routes
    .filter((r) => r.index)
    .map((r) => ({ url: `${SITE_URL}${r.href === "/" ? "" : r.href}`, lastModified: r.updated }))
}
