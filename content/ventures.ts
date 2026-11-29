import type { Venture } from "./schema"

export const ventures: Venture[] = [
  {
    slug: "wslatl",
    name: "WSLATL LLC",
    role: "Founder and owner",
    period: "2026 to present",
    current: true,
    summary: "A hosting company in Missouri: VPS, dedicated servers and game server hosting.",
    description: [
      "WSLATL LLC is my hosting company, selling VPS, dedicated servers and game server hosting. I started it in April 2026.",
      "I designed and built its billing and client panel in Laravel with Livewire, PostgreSQL and Redis: invoices, payments, credits, refunds, support tickets, a client portal and role based permissions.",
      "The storefront is being connected to VirtFusion so customer servers are provisioned automatically, and game servers run on Pterodactyl. I handle the support and the business side too.",
    ],
    links: [
      { label: "wslatl.com", href: "https://wslatl.com" },
      { label: "Status page", href: "https://status.wslatl.com" },
      { label: "WSLATL on GitHub", href: "https://github.com/wslatl" },
      { label: "Reviews on Trustpilot", href: "https://www.trustpilot.com/review/wslatl.com" },
    ],
    updated: "2026-11-28",
  },
  {
    slug: "vulnradar",
    name: "VulnRadar",
    role: "Founder and developer",
    period: "February 2026 to present",
    current: true,
    summary: "An open source web vulnerability scanner, plus the CLI, SDK and extension around it.",
    description: [
      "VulnRadar is a web vulnerability scanner that gives you a real report: severity ratings, what it found and how to fix it. It grew out of Zero-Trace.",
      "It is free to use at vulnradar.dev, open source and self hostable, with a command line tool, a Python SDK and a browser extension around it. I designed, built and host the site on a Linux server I manage.",
    ],
    links: [
      { label: "vulnradar.dev", href: "https://vulnradar.dev" },
      { label: "VulnRadar on GitHub", href: "https://github.com/VulnRadar" },
      { label: "YouTube", href: "https://www.youtube.com/@VulnRadar" },
      { label: "TikTok", href: "https://www.tiktok.com/@vulnradar" },
      { label: "Instagram", href: "https://www.instagram.com/vulnradar/" },
      { label: "X", href: "https://x.com/vulnradardev" },
      { label: "Discord", href: "https://discord.gg/Y7R6hdGbNe" },
    ],
    updated: "2026-11-28",
  },
  {
    slug: "disutils",
    name: "Disutils Team",
    role: "Owner and developer",
    period: "2024 to 2025",
    current: false,
    summary: "A team that built free Discord bots. Concluded in late 2025.",
    description: [
      "Disutils Team started as UniBot and became a team with its own GitHub organization and website in October 2024.",
      "We built free Discord bots for music, games with an in server economy and server utilities, along with disckit, our open source Python toolkit.",
      "The team concluded active development in late 2025, having reached 1,500+ servers and 150,000+ users. Its repositories stay up on GitHub.",
    ],
    links: [{ label: "Disutils on GitHub", href: "https://github.com/disutils" }],
    updated: "2026-11-28",
  },
]
