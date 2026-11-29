import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"
import { OS_VERSION } from "@/lib/site"

export const metadata = pageMetadata("/settings")

export default function SettingsPage() {
  return <AppPage href="/settings" app="settings" version={OS_VERSION} />
}
