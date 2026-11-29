import type { ReactNode } from "react"
import { JsonLd } from "@/components/json-ld"
import { structuredData } from "@/lib/jsonld"
import { getRoute, type AppId, type RouteEntry } from "@/lib/registry"
import { docTitle } from "@/lib/seo"
import { Window } from "./wm/window"

export const winMeta = (r: RouteEntry) => ({
  href: r.href,
  app: r.app,
  name: r.name,
  path: r.path,
  docTitle: docTitle(r),
  icon: r.icon,
  size: r.size,
})

// Apps whose pages are text and links only. Anything with state of its own
// (a game, the terminal, a player, a viewer) stays off this list, because the
// Shell has to draw its window from the start to keep that state.
const STILL = new Set<AppId>([
  "home", "about", "timeline", "projects", "ventures", "skills", "open-source",
  "activity", "videos", "friends", "contact", "hire", "resume", "security", "privacy", "terms",
])

/** A page's window. The route registry supplies its title, path and icon. */
export function AppWindow({ href, children }: { href: string; children: ReactNode }) {
  const route = getRoute(href)
  return (
    <Window meta={winMeta(route)} still={STILL.has(route.app) || href === "/games"}>
      {children}
      <JsonLd nodes={structuredData(href)} />
    </Window>
  )
}
