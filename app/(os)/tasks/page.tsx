import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/tasks")

export default function TasksPage() {
  return <AppPage href="/tasks" app="tasks" />
}
