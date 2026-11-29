import type { TimelineEntry } from "./schema"

// Oldest first, dated from public history. No start year for coding is given
// on purpose, and private repositories are not described.
export const timeline: TimelineEntry[] = [
  { period: "Aug 2023", title: "Joined GitHub", body: "Opened the GitHub account everything since has been built on.", href: "/activity" },
  { period: "Oct 2023", title: "A guide to Discord buttons", body: "Published a guide to buttons in discord.py as a gist." },
  {
    period: "Late 2023",
    title: "The first Discord bot",
    body: "Wanted to join a dev team called Loop, so I built my first Discord bot to get noticed.",
  },
  { period: "Mar 2024", title: "UniBot", body: "Building UniBot, my first Discord bot with a community." },
  {
    period: "Apr 2024",
    title: "First outside contribution",
    body: "First merged pull request to a project that was not mine: JetBrains/swot.",
    href: "/open-source",
  },
  {
    period: "Oct 2024",
    title: "Disutils Team",
    body: "UniBot became Disutils Team, with its own GitHub organization and website.",
    href: "/ventures/disutils",
  },
  {
    period: "Oct to Nov 2024",
    title: "disckit",
    body: "Started disckit, a Python toolkit for Discord bots. First PyPI release on 10 November 2024.",
    href: "/projects/disckit",
  },
  { period: "2024 to 2025", title: "DevOps at Ignited Hosting", body: "Looked after a hosting company's infrastructure and its support side.", href: "/resume" },
  { period: "Feb 2025", title: "600 servers", body: "My bots were in more than 600 Discord servers." },
  { period: "Mar 2025", title: "rejectmodders.dev", body: "The first version of this site went up.", href: "/projects/rejectmodders-dev" },
  { period: "2025", title: "High school diploma", body: "Graduated high school." },
  { period: "Jun 2025", title: "DisMusic", body: "Released DisMusic, a free Discord music bot.", href: "/projects/dismusic" },
  { period: "Jul 2025", title: "Flappy Bird", body: "A Flappy Bird clone in Pygame.", href: "/projects/flappy-bird" },
  {
    period: "Aug 2025",
    title: "Zero-Trace",
    body: "A command line vulnerability scanner. disckit 1.1.4 shipped the same week.",
    href: "/projects/zero-trace",
  },
  {
    period: "Sep 2025 to May 2026",
    title: "Cybersecurity coursework",
    body: "Online cybersecurity coursework at Moberly Area Community College.",
    href: "/resume",
  },
  {
    period: "Late 2025",
    title: "Disutils Team wraps up",
    body: "The team concluded active development, having reached 1,500+ servers and 150,000+ users, as its archive notice puts it.",
    href: "/ventures/disutils",
  },
  { period: "Feb 2026", title: "VulnRadar 1.0.0", body: "Grown from Zero-Trace, VulnRadar shipped version 1.0.0 on 9 February.", href: "/projects/vulnradar" },
  { period: "Mar 2026", title: "Python SDK", body: "The VulnRadar Python SDK arrived on PyPI.", href: "/projects/python-sdk" },
  {
    period: "Apr 2026",
    title: "WSLATL",
    body: "Started WSLATL, with its GitHub organization on 18 April. It later became WSLATL LLC.",
    href: "/ventures/wslatl",
  },
  { period: "Apr 2026", title: "Walmart", body: "Started as an online grocery pickup associate.", href: "/resume" },
  { period: "Jun 2026", title: "Two new sites", body: "Began wslatl.com and littlerahbit.com.", href: "/projects/wslatl-com" },
  { period: "Aug 2026", title: "VulnRadar CLI", body: "The VulnRadar CLI was published on npm.", href: "/projects/vulnradar-cli" },
  { period: "Sep 2026", title: "A retro terminal", body: "This site was rebuilt as a retro terminal." },
  {
    period: "Nov 2026",
    title: "Releases and RejectOS",
    body: "wslatl.com 1.0.0 on 1 November and VulnRadar 3.9.2. The CLI and browser extension moved to their own repositories, and this site became RejectOS.",
    href: "/system",
  },
]
