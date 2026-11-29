import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/clock")

export default function ClockPage() {
  return <AppPage href="/clock" app="clock" />
}
