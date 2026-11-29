import type { Venture } from "./schema"

export const ventures: Venture[] = [
  {
    slug: "vulnradar",
    name: "VulnRadar",
    role: "Founder",
    period: "Late 2025 to now",
    current: true,
    summary: "An open source web vulnerability scanner, plus the CLI, SDK and extension around it.",
    description: [
      "VulnRadar is my main project. It scans websites for security vulnerabilities and gives you a real report: severity ratings, what it found, and exactly how to fix it.",
      "It is free to use at vulnradar.dev, open source and self hostable. Around the scanner sit a command line tool for CI, a Python SDK and a browser extension.",
    ],
    links: [
      { label: "vulnradar.dev", href: "https://vulnradar.dev" },
      { label: "VulnRadar on GitHub", href: "https://github.com/VulnRadar" },
    ],
    updated: "2026-11-28",
  },
  {
    slug: "wslatl",
    name: "WSLATL LLC",
    role: "Founder and CEO",
    period: "Early 2026 to now",
    current: true,
    summary: "A hosting company in Missouri: VPS, game servers, dedicated servers and web hosting.",
    description: [
      "WSLATL LLC is a hosting company I started in early 2026. It grew out of the hosting work I was doing through Disutils Team.",
      "It offers VPS, game server, dedicated server and web hosting, and has been picking up solid momentum since launch.",
    ],
    links: [
      { label: "wslatl.com", href: "https://wslatl.com" },
      { label: "WSLATL on GitHub", href: "https://github.com/wslatl" },
    ],
    updated: "2026-11-28",
  },
  {
    slug: "disutils",
    name: "Disutils Team",
    role: "Founder and former lead",
    period: "Mid 2024 to mid 2025",
    current: false,
    summary: "A team built around Discord tooling and bot development. Inactive now.",
    description: [
      "Disutils Team started as UniBot and grew into an org built around Discord tooling and bot development. We shipped disckit, DisMusic and is-it.pink, and ran a hosting service for members for a while.",
      "Eventually I moved on to focus fully on security work. The team is inactive, and its repositories stay up on GitHub.",
    ],
    links: [{ label: "Disutils on GitHub", href: "https://github.com/disutils" }],
    updated: "2025-12-16",
  },
]
