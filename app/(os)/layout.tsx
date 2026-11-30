import Script from "next/script"
import type { ReactNode } from "react"
import { analyticsToken, BEACON_SRC } from "@/lib/analytics"
import { hasPublishedPosts } from "@/lib/gallery/posts"
import { siteSettings } from "@/lib/gallery/settings"
import { OS_VERSION } from "@/lib/site"
import { Announcement } from "@/os/shell/announcement"
import { BootScreen, DesktopIcons, Dock, HomeWidgets } from "@/os/shell/desktop"
import { Shell } from "@/os/shell/shell"
import { Wallpaper } from "@/os/shell/wallpaper"

export default async function OsLayout({ children }: { children: ReactNode }) {
  const [{ announcement, label, now }, writing] = await Promise.all([siteSettings(), hasPublishedPosts()])
  const token = analyticsToken()
  return (
    <>
      <a href="#main" className="skip">Skip to the open window</a>
      <Shell
        icons={<DesktopIcons writing={writing} widgets={<HomeWidgets status={label} now={now} />} />}
        dock={<Dock />}
        wallpaper={<Wallpaper desk />}
        version={OS_VERSION}
      >
        {children}
      </Shell>
      <BootScreen version={OS_VERSION} />
      {announcement && <Announcement text={announcement.text} href={announcement.href} />}
      {token && <Script src={BEACON_SRC} type="module" data-cf-beacon={JSON.stringify({ token })} />}
    </>
  )
}
