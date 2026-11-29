// Server rendered parts of the shell: wallpaper, desktop icons, the phone
// dock and the boot screen. None of it ships as client code.
import Link from "next/link"
import { apps, desktopLinks } from "@/lib/registry"
import { Icon, Mark } from "../icons"

const traces = [
  "M-20 180H360L420 240H760L820 180H1100",
  "M1620 120H1300L1240 180V420L1300 480H1620",
  "M200 1020V760L260 700H640L700 640V520",
  "M1620 760H1180L1120 820V1020",
  "M900 1020V880L960 820H1060",
  "M-20 520H120L180 580V700",
  "M520 -20V80L580 140H980L1040 80V-20",
  "M1400 1020V900L1460 840H1620",
  "M-20 860H80L140 920V1020",
]
const vias: [number, number][] = [[1100, 180], [700, 520], [1060, 820], [180, 700], [1240, 300]]

export function Wallpaper() {
  return (
    <div className="wallpaper" aria-hidden="true">
      <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">
        <g className="traces">
          {traces.map((d) => (
            <path key={d} d={d} />
          ))}
          {vias.map(([x, y]) => (
            <circle key={`${x}${y}`} cx={x} cy={y} r="6" />
          ))}
        </g>
        <g className="pulses">
          {traces.slice(0, 5).map((d, i) => (
            <path key={d} d={d} pathLength={100} style={{ animationDelay: `${i * -2.3}s`, animationDuration: `${9 + i * 2}s` }} />
          ))}
        </g>
      </svg>
    </div>
  )
}

export function DesktopIcons() {
  return (
    <nav className="icons" aria-label="Apps">
      <ul>
        {apps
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
