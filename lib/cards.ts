// Which URL has which share card. Pure data, so pages, the image route and
// the specs agree on it.
import { profile } from "@/content/profile"
import { getGame, getProject, getVenture, routes, type RouteEntry } from "./registry"

export const CARD_SIZE = { width: 1200, height: 630 }

export interface Card {
  /** Path under /og, without the ".png". */
  key: string
  path: string
  title: string
  line: string
}

const clip = (text: string, max = 96) => (text.length <= max ? text : `${text.slice(0, text.lastIndexOf(" ", max)).replace(/[,.:;]$/, "")}...`)

function card(r: RouteEntry): Card {
  const slug = r.href.split("/").pop()!
  const record = r.parent === "/projects" ? getProject(slug) : r.parent === "/ventures" ? getVenture(slug) : r.parent === "/games" ? getGame(slug) : undefined
  const home = r.href === "/"
  return {
    key: home ? "home" : r.href.slice(1),
    path: r.path,
    title: home ? profile.name : r.title,
    line: clip(home ? profile.role : (record?.summary ?? r.description)),
  }
}

/** One card for every page search engines list. */
export const cards: Card[] = routes.filter((r) => r.index).map((r) => card(r.parent === "/ventures" ? { ...r, title: r.name } : r))

/** The card a URL shares. Pages that are not listed share the home card. */
export const cardFor = (href: string) => cards.find((c) => c.key === href.slice(1)) ?? cards[0]

export const cardImage = (href: string) => {
  const c = cardFor(href)
  return { url: `/og/${c.key}.png`, ...CARD_SIZE, type: "image/png", alt: `RejectOS window titled ${c.title}. ${c.line}` }
}
