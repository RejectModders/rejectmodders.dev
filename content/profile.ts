import type { Profile } from "./schema"

export const profile: Profile = {
  name: "Liam Henry",
  alternateName: "RejectModders",
  role: "Hosting company founder and web developer",
  tagline: "Hosting company founder and web developer from Missouri. I build, deploy and support real products.",
  location: { region: "Missouri", country: "US", display: "Missouri" },
  email: "liam@rejectmodders.dev",
  status: {
    label: "Open to opportunities",
    detail: "IT, web development, support and operations. Email is the fastest way to reach me.",
  },
  languages: ["PHP", "JavaScript", "TypeScript", "Python", "HTML and CSS", "C", "C++", "C#", "Bash"],
  bio: [
    "Hey, I'm Liam Henry, better known online as RejectModders. I own WSLATL LLC, a hosting company, and I build VulnRadar, a web vulnerability scanner.",
    "My work runs across Linux servers, Laravel and Next.js development, databases and customer support. I write PHP, TypeScript and Python most of the time.",
    "I got into security because I genuinely enjoy figuring out how things break, and I took cybersecurity coursework at Moberly Area Community College from September 2025 to May 2026.",
  ],
  now: [
    "Running WSLATL LLC: the hosting, the billing and client panel, and customer support.",
    "Building VulnRadar and its tools: the CLI, the Python SDK and the browser extension.",
    "Working as an online grocery pickup associate at Walmart.",
  ],
  focus: [
    {
      title: "Servers and hosting",
      body: "Linux server administration, VPS and dedicated servers, VirtFusion provisioning, and game servers on Pterodactyl and Wings.",
      link: { label: "WSLATL LLC", href: "/ventures/wslatl" },
    },
    {
      title: "Web development",
      body: "Laravel and Livewire for the billing panel, React and Next.js for the web, with PostgreSQL and Redis underneath.",
      link: { label: "See projects", href: "/projects" },
    },
    {
      title: "Vulnerability research",
      body: "I wanted to understand how things break. VulnRadar came out of that: a scanner that actually tells you something useful.",
      link: { label: "vulnradar.dev", href: "https://vulnradar.dev" },
    },
    {
      title: "Building in public",
      body: "My security tools are open source. If you can't read the code, why would you trust it? Fork it and poke holes in it.",
      link: { label: "github.com/RejectModders", href: "https://github.com/RejectModders" },
    },
  ],
  links: {
    github: "https://github.com/RejectModders",
    discord: "https://discord.gg/28RuT8WsKT",
    wakatime: "https://wakatime.com/@RejectModders",
    site: "https://rejectmodders.dev",
    repo: "https://github.com/RejectModders/rejectmodders.dev",
  },
  socials: [
    { label: "GitHub", handle: "RejectModders", href: "https://github.com/RejectModders" },
    { label: "Discord profile", handle: "RejectModders", href: "https://discord.com/users/418941954252996609" },
    { label: "Discord server", handle: "discord.gg/28RuT8WsKT", href: "https://discord.gg/28RuT8WsKT" },
    { label: "YouTube", handle: "@RejectModders", href: "https://www.youtube.com/@RejectModders" },
    { label: "WakaTime", handle: "@RejectModders", href: "https://wakatime.com/@RejectModders" },
    { label: "Spotify", handle: "My profile", href: "https://open.spotify.com/user/31tfph3mamrlj4uch76albbptgay" },
    { label: "guns.lol", handle: "RejectModders", href: "https://guns.lol/RejectModders" },
    {
      label: "is-it.pink",
      handle: "is-it.pink",
      href: "https://is-it.pink",
      note: "A personal project: I bought the domain because I thought it was funny, turned it into a mini game, then retired it. Today it is just a simple terminal website that does nothing.",
    },
  ],
  responseTime: "Usually within 24 hours.",
  updated: "2026-11-28",
}
