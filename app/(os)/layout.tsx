import type { ReactNode } from "react"
import { hasPublishedPosts } from "@/lib/gallery/posts"
import { siteSettings } from "@/lib/gallery/settings"
import { OS_VERSION } from "@/lib/site"
import { Announcement } from "@/os/shell/announcement"
import { BootScreen, DesktopIcons, Dock } from "@/os/shell/desktop"
import { Shell } from "@/os/shell/shell"
import { Wallpaper } from "@/os/shell/wallpaper"

export default async function OsLayout({ children }: { children: ReactNode }) {
  const [{ announcement }, writing] = await Promise.all([siteSettings(), hasPublishedPosts()])
  return (
    <>
      <a href="#main" className="skip">Skip to the open window</a>
      <Shell
        icons={<DesktopIcons writing={writing} />}
        dock={<Dock />}
        wallpaper={<Wallpaper desk />}
        version={OS_VERSION}
      >
        {children}
      </Shell>
      <BootScreen version={OS_VERSION} />
      {announcement && <Announcement text={announcement.text} href={announcement.href} />}
    </>
  )
}
