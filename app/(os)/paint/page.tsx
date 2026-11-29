import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/paint")

export default function PaintPage() {
  return <AppPage href="/paint" app="paint" />
}
