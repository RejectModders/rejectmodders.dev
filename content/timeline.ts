import type { TimelineEntry } from "./schema"

// Oldest first. Periods follow the owner's own timeline (coding started in
// early 2023), not the older 2020 line on the GitHub profile.
export const timeline: TimelineEntry[] = [
  {
    period: "Early 2023",
    title: "Zero to coder",
    body: "Started from nothing. Picked up Python with no real direction, just messing around and seeing what stuck.",
  },
  {
    period: "Late 2023",
    title: "The bot that started it all",
    body: "Wanted to join a dev team called Loop but wasn't good enough yet, so I started building a Discord bot to get noticed and improve.",
  },
  {
    period: "Early 2024",
    title: "UniBot",
    body: "Turned that bot into a real project and started an org around it called UniBot. My first actual thing with a community.",
  },
  {
    period: "Mid 2024",
    title: "Disutils Team",
    body: "UniBot grew up and I rebranded it as Disutils Team. Built disckit, DisMusic and other Discord utilities, and ran a hosting service for members.",
    href: "/ventures/disutils",
  },
  {
    period: "Late 2024 to mid 2025",
    title: "A full year of Disutils",
    body: "Kept building and growing Disutils, expanded the hosting side, and picked up C, C++ and C# along the way.",
    href: "/projects/disckit",
  },
  {
    period: "Mid 2025",
    title: "Zero-Trace",
    body: "Wound down Disutils after a great run and built Zero-Trace, a command line scanner for finding hidden vulnerabilities.",
    href: "/projects/zero-trace",
  },
  {
    period: "Late 2025",
    title: "VulnRadar",
    body: "Zero-Trace grew into something much bigger. Founded VulnRadar as a proper platform with severity rated reports and fix guidance.",
    href: "/projects/vulnradar",
  },
  {
    period: "Early 2026",
    title: "WSLATL LLC",
    body: "Launched WSLATL LLC, a hosting company that grew out of the hosting work from the Disutils days.",
    href: "/ventures/wslatl",
  },
  {
    period: "Now",
    title: "Right now",
    body: "Growing VulnRadar, scaling WSLATL, shipping open source security tools, and trying to get better at everything I do.",
    href: "/about",
  },
]
