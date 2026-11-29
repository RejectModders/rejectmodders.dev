import type { ReactNode } from "react"
import { getRoute, type RouteEntry } from "@/lib/registry"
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

/** A page's window. The route registry supplies its title, path and icon. */
export function AppWindow({ href, children }: { href: string; children: ReactNode }) {
  return <Window meta={winMeta(getRoute(href))}>{children}</Window>
}
