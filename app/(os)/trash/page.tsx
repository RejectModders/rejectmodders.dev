import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/trash")

export default function TrashPage() {
  return <AppPage href="/trash" app="trash" />
}
