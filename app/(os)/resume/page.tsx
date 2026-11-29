import { ResumeDocument } from "@/components/resume-document"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/resume")

export default function Resume() {
  return (
    <AppWindow href="/resume">
      <ResumeDocument />
    </AppWindow>
  )
}
