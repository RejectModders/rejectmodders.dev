import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/pictures")

export default function PicturesPage() {
  return <AppPage href="/pictures" app="pictures" />
}
