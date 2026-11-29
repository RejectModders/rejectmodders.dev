import type { ReactNode } from "react"
import { OS_VERSION } from "@/lib/site"
import { BootScreen, DesktopIcons, Dock } from "@/os/shell/desktop"
import { Shell } from "@/os/shell/shell"
import { Wallpaper } from "@/os/shell/wallpaper"

export default function OsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip">Skip to the open window</a>
      <Shell
        icons={<DesktopIcons />}
        dock={<Dock />}
        wallpaper={<Wallpaper desk />}
        version={OS_VERSION}
      >
        {children}
      </Shell>
      <BootScreen version={OS_VERSION} />
    </>
  )
}
