// Server rendered parts of the shell: desktop icons, the phone
// dock and the boot screen. None of it ships as client code.
import Link from "next/link"
import { apps, desktopLinks, writingApp } from "@/lib/registry"
import { Icon, Mark } from "../icons"

export function DesktopIcons({ writing = false }: { writing?: boolean }) {
  return (
    <nav className="icons" aria-label="Apps">
      <ul>
        {[...apps, ...(writing ? [writingApp] : [])]
          .filter((a) => a.app !== "home")
          .map((a) => (
            <li key={a.href} data-item data-desk={a.desktop || undefined}>
              <Link href={a.href} className="icon" prefetch={false}>
                <span className="icon-glyph">
                  <Icon name={a.icon} size={28} />
                </span>
                <span className="icon-label">{a.name}</span>
              </Link>
            </li>
          ))}
        {desktopLinks.map((l) => (
          <li key={l.href} data-item data-desk>
            <a href={l.href} className="icon" target="_blank" rel="noopener noreferrer">
              <span className="icon-glyph">
                <Icon name={l.icon} size={28} />
              </span>
              <span className="icon-label">{l.name}</span>
              <span className="sr-only"> website (opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export function Dock() {
  return (
    <nav className="dock" aria-label="Dock">
      <ul>
        {apps
          .filter((a) => a.dock)
          .map((a) => (
            <li key={a.href}>
              <Link href={a.href} className="dock-item" prefetch={false}>
                <Icon name={a.icon} size={26} />
                <span>{a.name}</span>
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
