import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/notes")

export default function NotesPage() {
  return <AppPage href="/notes" app="notes" />
}
