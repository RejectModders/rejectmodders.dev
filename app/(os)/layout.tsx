import type { ReactNode } from "react"
import { launcherIndex } from "@/lib/registry"
import { OS_VERSION } from "@/lib/site"
import { BootScreen, DesktopIcons, Dock, Wallpaper } from "@/os/shell/desktop"
import { Shell } from "@/os/shell/shell"

export default function OsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <a href="#main" className="skip">Skip to the open window</a>
      <Shell
        icons={<DesktopIcons />}
        dock={<Dock />}
        wallpaper={<Wallpaper />}
        index={launcherIndex}
        version={OS_VERSION}
      >
        {children}
      </Shell>
      <BootScreen version={OS_VERSION} />
    </>
  )
}
