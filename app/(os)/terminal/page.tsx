import { Header } from "@/components/content"
import { vfs } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { OS_VERSION } from "@/lib/site"
import { AppWindow } from "@/os/app-window"
import { Terminal } from "@/os/apps/terminal"
import { HELP } from "@/os/apps/terminal-commands"

export const metadata = pageMetadata("/terminal")

export default function TerminalPage() {
  return (
    <AppWindow href="/terminal">
      <article className="doc doc-wide">
        <Header kicker="rmsh" title="Terminal" lede="A small shell over the RejectOS file system. Type help to start, Up and Down for history." />
        <Terminal help={HELP} root={vfs} version={OS_VERSION} />
      </article>
    </AppWindow>
  )
}
