import { AppPage } from "@/components/app-page"
import { pageMetadata } from "@/lib/seo"

export const metadata = pageMetadata("/calculator")

export default function CalculatorPage() {
  return <AppPage href="/calculator" app="calculator" />
}
