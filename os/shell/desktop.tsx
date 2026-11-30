// Server rendered parts of the shell: the app icons (a column grid on the
// desktop, swipeable home screens on a phone or tablet), the home screen
// widgets, the dock and the boot screen. None of it ships as client code.
import Link from "next/link"
import type { ReactNode } from "react"
import { profile } from "@/content/profile"
import { projects } from "@/content/projects"
import { apps, desktopLinks, writingApp, type AppDef } from "@/lib/registry"
import { Icon, Mark, type IconName } from "../icons"
import { HOME_PAGES, type HomePage } from "./home-pages"

function Face({ name, icon }: { name: string; icon: IconName }) {
  return (
    <>
      <span className="icon-glyph">
        <Icon name={icon} size={28} />
      </span>
      <span className="icon-label">{name}</span>
    </>
  )
}

function AppIcon({ a, desk }: { a: AppDef; desk?: boolean }) {
  return (
    <li data-item data-desk={desk || undefined}>
      <Link href={a.href} className="icon" prefetch={false}>
        <Face name={a.name} icon={a.icon} />
      </Link>
    </li>
  )
}

function SiteLink({ l, desk }: { l: (typeof desktopLinks)[number]; desk?: boolean }) {
  return (
    <li data-item data-desk={desk || undefined}>
      <a href={l.href} className="icon" target="_blank" rel="noopener noreferrer">
        <Face name={l.name} icon={l.icon} />
        <span className="sr-only"> website (opens in a new tab)</span>
      </a>
    </li>
  )
}

/**
 * One list of icons for every shell, grouped by home screen. The desktop
 * dissolves the groups into one grid. Writing and the outside links come last
 * on the desktop but sit on the first home screen, so those few are written in
 * both places; the style sheet only ever shows one of the two.
 */
export function DesktopIcons({ writing = false, widgets }: { writing?: boolean; widgets?: ReactNode }) {
  return (
    <nav className="icons" aria-label="Apps">
      <div className="pager">
        {(Object.keys(HOME_PAGES) as HomePage[]).map((page) => (
          <div key={page} className="home-page" data-page={page} tabIndex={-1}>
            {page === "home" ? widgets : <h2 className="page-title">{HOME_PAGES[page]}</h2>}
            <ul>
              {apps
                .filter((a) => a.app !== "home" && a.homePage === page)
                .map((a) => (
                  <AppIcon key={a.href} a={a} desk={a.desktop} />
                ))}
              {writing && writingApp.homePage === page && <AppIcon a={writingApp} />}
              {page === "home" && desktopLinks.map((l) => <SiteLink key={l.href} l={l} />)}
            </ul>
          </div>
        ))}
        <ul className="desk-last">
          {writing && <AppIcon a={writingApp} desk />}
          {desktopLinks.map((l) => (
            <SiteLink key={l.href} l={l} desk />
          ))}
        </ul>
      </div>
    </nav>
  )
}

/** Who this is, what is going on now and one project. A phone shows only the first. */
export function HomeWidgets({ status, now }: { status: string; now: string[] }) {
  const featured = projects.find((p) => p.featured)
  return (
    <div className="widgets">
      <div className="widget widget-id">
        {/* Plain img: next/image's optimizer is turned off on this site. Lazy, so the desktop never asks for it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/avatar.png" alt="" width={76} height={76} loading="lazy" />
        <div>
          <p className="widget-name">{profile.name}</p>
          <p className="widget-where">{profile.alternateName}, {profile.location.display}</p>
          <p className="chip chip-accent chip-dot">{status}</p>
        </div>
      </div>
      <section className="widget widget-now">
        <h2>Right now</h2>
        <ul>
          {now.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      {featured && (
        <section className="widget widget-featured">
          <h2>Featured</h2>
          <h3>
            <Link href={`/projects/${featured.slug}`} prefetch={false}>{featured.name}</Link>
          </h3>
          <p>{featured.summary}</p>
        </section>
      )}
    </div>
  )
}

export function Dock() {
  return (
    <nav className="dock" aria-label="Dock">
      <ul>
        {apps
          .filter((a) => a.dock)
          .sort((a, b) => a.dock! - b.dock!)
          .map((a) => (
            <li key={a.href} data-wide={a.dock! > 4 || undefined}>
              <Link href={a.href} className="dock-item" prefetch={false}>
                <Icon name={a.icon} size={28} />
                <span className="sr-only">{a.name}</span>
              </Link>
            </li>
          ))}
      </ul>
    </nav>
  )
}

/** Shown only while the head script keeps data-boot set. */
export function BootScreen({ version }: { version: string }) {
  return (
    <div className="boot" aria-hidden="true">
      <div className="boot-inner">
        <Mark size={56} className="boot-mark" />
        <p className="boot-name">RejectOS</p>
        <p className="boot-ver">version {version}</p>
        <div className="boot-bar">
          <span />
        </div>
        <ul className="boot-lines">
          <li>mounting /home/liam</li>
          <li>starting rmwm</li>
          <li>ready</li>
        </ul>
        <p className="boot-skip">Press any key or click to skip</p>
      </div>
    </div>
  )
}
