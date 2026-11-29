// A page whose window is an app: the server renders what it is, and the app
// itself loads when the window is drawn.
import { getRoute } from "@/lib/registry"
import { AppWindow } from "@/os/app-window"
import { Lazy, type LazyApp } from "@/os/apps/lazy"

export function AppPage({ href, app, version }: { href: string; app: LazyApp; version?: string }) {
  const route = getRoute(href)
  return (
    <AppWindow href={href}>
      <div className="app-page app-full">
        <h1 className="sr-only">{route.title}</h1>
        <Lazy name={app} version={version}>
          <p className="empty">{route.description}</p>
        </Lazy>
      </div>
    </AppWindow>
  )
}
