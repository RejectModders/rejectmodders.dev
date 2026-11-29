// Structured data for search engines, derived from content/. Only public facts.
import { profile } from "@/content/profile"
import { ventures } from "@/content/ventures"
import type { Project, Venture } from "@/content/schema"
import { cardImage } from "./cards"
import { findRoute, getProject, getVenture, type RouteEntry } from "./registry"
import { OS_NAME, SITE_NAME, SITE_URL } from "./site"

type Node = Record<string, unknown>

export const pageUrl = (href: string) => `${SITE_URL}${href === "/" ? "" : href}`

const PERSON_ID = `${SITE_URL}/#person`
const WEBSITE_ID = `${SITE_URL}/#website`
const orgId = (v: Venture) => `${pageUrl(`/ventures/${v.slug}`)}#organization`
const personRef = { "@type": "Person", "@id": PERSON_ID, name: profile.name, url: SITE_URL }

/** A venture's own website when it has one, otherwise its first public link. */
const organization = (v: Venture): Node => {
  const [home, ...others] = v.links.map((l) => l.href)
  return {
    "@type": "Organization",
    "@id": orgId(v),
    name: v.name,
    description: v.summary,
    url: home,
    ...(others.length ? { sameAs: others.filter((href) => !/status\.|discord\.gg/.test(href)) } : {}),
    founder: personRef,
  }
}

const person = (): Node => ({
  "@type": "Person",
  "@id": PERSON_ID,
  name: profile.name,
  alternateName: profile.alternateName,
  url: SITE_URL,
  image: `${SITE_URL}/avatar.png`,
  email: `mailto:${profile.email}`,
  jobTitle: profile.role,
  description: profile.tagline,
  address: { "@type": "PostalAddress", addressRegion: profile.location.region, addressCountry: profile.location.country },
  worksFor: { "@id": orgId(getVenture("wslatl")!) },
  knowsAbout: [...profile.focus.map((f) => f.title), ...profile.languages],
  sameAs: profile.socials.map((s) => s.href).filter((href) => !/is-it\.pink|discord\.gg/.test(href)),
})

const home = (route: RouteEntry): Node[] => [
  {
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: SITE_NAME,
    alternateName: [profile.alternateName, OS_NAME],
    url: SITE_URL,
    inLanguage: "en",
    publisher: { "@id": PERSON_ID },
  },
  {
    "@type": "ProfilePage",
    "@id": `${SITE_URL}/#profile`,
    url: SITE_URL,
    name: route.title,
    dateModified: route.updated,
    isPartOf: { "@id": WEBSITE_ID },
    mainEntity: { "@id": PERSON_ID },
  },
  person(),
  ...ventures.filter((v) => v.current).map(organization),
]

const categories: Record<Project["category"], string> = {
  security: "SecurityApplication",
  hosting: "BusinessApplication",
  web: "WebApplication",
  discord: "DeveloperApplication",
  games: "GameApplication",
}

/** VulnRadar and the tools that have been released as packages or builds. */
export const isReleasedSoftware = (p: Project) => p.slug === "vulnradar" || p.status === "released" || Boolean(p.packages)

const software = (p: Project, href: string): Node => ({
  "@type": "SoftwareApplication",
  name: p.name,
  description: p.summary,
  url: p.links.live ?? pageUrl(href),
  mainEntityOfPage: pageUrl(href),
  image: `${SITE_URL}${cardImage(href).url}`,
  applicationCategory: categories[p.category],
  operatingSystem: p.slug === "vulnradar" ? "Web" : "Any",
  author: personRef,
  sameAs: [p.links.repo, ...(p.packages?.map((x) => x.href) ?? [])].filter(Boolean),
  // A published licence means the software is free to get.
  ...(p.license ? { license: `https://spdx.org/licenses/${p.license}.html`, offers: { "@type": "Offer", price: 0, priceCurrency: "USD" } } : {}),
})

/** The trail from Home to a page, as [name, address] pairs. */
export const breadcrumbs = (trail: [string, string][]): Node => ({
  "@type": "BreadcrumbList",
  itemListElement: [["Home", "/"] as [string, string], ...trail].map(([name, href], i) => ({ "@type": "ListItem", position: i + 1, name, item: pageUrl(href) })),
})

/** One post in the Writing app. */
export const blogPosting = (p: { slug: string; title: string; description: string; published: string; updated: string }): Node => ({
  "@type": "BlogPosting",
  headline: p.title,
  description: p.description,
  datePublished: p.published,
  dateModified: p.updated > p.published ? p.updated : p.published,
  url: pageUrl(`/writing/${p.slug}`),
  mainEntityOfPage: pageUrl(`/writing/${p.slug}`),
  author: personRef,
})

/** Every node a registered page describes itself with. */
export function structuredData(href: string): Node[] {
  const route = findRoute(href)
  if (!route?.index) return []
  if (href === "/") return home(route)
  const parent = route.parent ? findRoute(route.parent) : undefined
  if (!parent) return []
  const slug = href.split("/").pop()!
  const nodes = [breadcrumbs([[parent.name, parent.href], [route.name, href]])]
  const project = parent.href === "/projects" ? getProject(slug) : undefined
  if (project && isReleasedSoftware(project)) nodes.push(software(project, href))
  const venture = parent.href === "/ventures" ? getVenture(slug) : undefined
  if (venture) nodes.push(organization(venture))
  return nodes
}

/** JSON for a script element: no "<" survives, so content cannot close it. */
export const jsonLdText = (nodes: Node[]) => JSON.stringify({ "@context": "https://schema.org", "@graph": nodes }).replace(/</g, "\\u003c")
