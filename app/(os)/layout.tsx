import type { ReactNode } from "react"
import { profile } from "@/content/profile"
import { launcherIndex } from "@/lib/registry"
import { OS_VERSION, SITE_URL } from "@/lib/site"
import { BootScreen, DesktopIcons, Dock, Wallpaper } from "@/os/shell/desktop"
import { Shell } from "@/os/shell/shell"

// Who the site is about, for search engines. Only public facts.
const person = {
  "@context": "https://schema.org",
  "@type": "Person",
  name: profile.name,
  alternateName: profile.alternateName,
  url: SITE_URL,
  image: `${SITE_URL}/avatar.png`,
  email: `mailto:${profile.email}`,
  jobTitle: profile.role,
  address: { "@type": "PostalAddress", addressRegion: profile.location.region, addressCountry: profile.location.country },
  worksFor: { "@type": "Organization", name: "WSLATL LLC", url: "https://wslatl.com" },
  sameAs: profile.socials.map((s) => s.href).filter((href) => !/is-it\.pink|discord\.gg/.test(href)),
}

export default function OsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(person).replace(/</g, "\\u003c") }} />
      <a href="#main" className="skip">Skip to the open window</a>
      <Shell
        icons={<DesktopIcons />}
        dock={<Dock />}
        wallpaper={<Wallpaper />}
        index={launcherIndex}
        version={OS_VERSION}
      >
        {children}
      </Shell>
      <BootScreen version={OS_VERSION} />
    </>
  )
}
