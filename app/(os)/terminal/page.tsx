import Link from "next/link"
import { siteSettings } from "@/lib/gallery/settings"
import { pageMetadata } from "@/lib/seo"
import { terminalFiles } from "@/lib/terminal-files"
import { OS_VERSION } from "@/lib/site"
import { AppWindow } from "@/os/app-window"
import { Terminal } from "@/os/apps/terminal/terminal"
import { entries, HOME, lookup } from "@/os/term/fs"

export const metadata = pageMetadata("/terminal")

export default async function TerminalPage() {
  const files = terminalFiles(await siteSettings())
  const home = lookup(files, HOME).node!
  const names = entries(home).map(([name, n]) => (n.children ? `${name}/` : name))
  return (
    <AppWindow href="/terminal">
      <Terminal files={files} version={OS_VERSION}>
        {/* What crawlers and visitors without JavaScript read. */}
        <div className="tty">
          <h1 className="sr-only">Terminal</h1>
          <div className="tty-screen">
            <pre>
              {lookup(files, "/etc/motd").node?.text}
              {"\nliam@rejectos:~$ ls\n"}
              {names.join("  ")}
              {"\n\nliam@rejectos:~$ cat about.md\n"}
              {lookup(files, `${HOME}/about.md`).node?.text}
            </pre>
            <p>
              The shell needs JavaScript. The same files are in <Link href="/files/home/liam">Files</Link>.
            </p>
          </div>
        </div>
      </Terminal>
    </AppWindow>
  )
}
