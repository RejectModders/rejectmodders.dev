import { Header } from "@/components/content"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Settings } from "@/os/apps/settings"

export const metadata = pageMetadata("/settings")

export default function SettingsPage() {
  return (
    <AppWindow href="/settings">
      <article className="doc">
        <Header kicker="preferences" title="Settings" lede="Everything here is saved in this browser only." />
        <Settings />
      </article>
    </AppWindow>
  )
}
