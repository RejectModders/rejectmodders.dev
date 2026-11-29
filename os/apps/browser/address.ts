// What the address bar understands. Only the browser's own pages and
// Wikipedia show inside the window; every other site opens in a real tab.

export const BUILT_IN = ["home", "resume", "projects", "history"] as const
export type BuiltIn = (typeof BUILT_IN)[number]

export type Page =
  | { kind: "page"; name: BuiltIn }
  | { kind: "search"; query: string }
  | { kind: "article"; id: number }
  | { kind: "external"; url: string }
  /** Another page of this site, which opens as its own window. */
  | { kind: "app"; href: string }

const page = (name: BuiltIn): Page => ({ kind: "page", name })
const isBuiltIn = (name: string): name is BuiltIn => (BUILT_IN as readonly string[]).includes(name)

function sitePath(path: string): Page {
  const clean = path.replace(/[?#].*$/, "").replace(/(?<=.)\/+$/, "")
  if (clean === "/" || clean === "") return page("home")
  const name = clean.slice(1)
  return isBuiltIn(name) ? page(name) : { kind: "app", href: clean }
}

export function parseAddress(input: string): Page {
  const text = input.trim()
  if (!text) return page("home")
  const own = /^rejectos:\/\/([a-z]*)(?:\/?\?q=(.*))?\/?$/i.exec(text)
  if (own) {
    const name = own[1].toLowerCase()
    if (name === "search" && own[2]) return { kind: "search", query: safeDecode(own[2]) }
    return page(isBuiltIn(name) ? name : "home")
  }
  if (isBuiltIn(text.toLowerCase())) return page(text.toLowerCase() as BuiltIn)
  if (text.startsWith("/") && !text.includes(" ")) return sitePath(text)
  const site = /^(?:https?:\/\/)?(?:www\.)?rejectmodders\.dev(\/\S*)?$/i.exec(text)
  if (site) return sitePath(site[1] ?? "/")
  const article = /^(?:https?:\/\/)?en\.wikipedia\.org\/\?curid=(\d+)$/i.exec(text)
  if (article) return { kind: "article", id: Number(article[1]) }
  // Only web addresses count as addresses; javascript: and the rest are just words.
  const url = /^https?:\/\//i.test(text) ? text : /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(text) ? `https://${text}` : null
  if (url && !url.includes(" ") && URL.canParse(url)) return { kind: "external", url: new URL(url).href }
  return { kind: "search", query: text }
}

function safeDecode(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

/** What the address bar shows for a page; typing it again gets the same page. */
export function addressOf(p: Page) {
  if (p.kind === "page") return `rejectos://${p.name}`
  // Only % needs escaping for the text to read back the same.
  if (p.kind === "search") return `rejectos://search?q=${p.query.replace(/%/g, "%25")}`
  if (p.kind === "article") return `https://en.wikipedia.org/?curid=${p.id}`
  return p.kind === "external" ? p.url : p.href
}
