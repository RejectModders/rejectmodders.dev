import type { Profile } from "./schema"

export const profile: Profile = {
  name: "Liam",
  alternateName: "RejectModders",
  role: "Cybersecurity developer",
  tagline: "Cybersecurity developer from Missouri, building things I actually care about.",
  location: { region: "Missouri", country: "USA", display: "Missouri, USA" },
  email: "liam@rejectmodders.dev",
  status: {
    label: "Open to opportunities",
    detail: "Security tooling, Python, C and C++, TypeScript. Email is the fastest way to reach me.",
  },
  startedCoding: "Early 2023",
  languages: ["Python", "C", "C++", "C#", "JavaScript", "TypeScript", "Bash"],
  bio: [
    "Hey, I'm Liam, better known online as RejectModders. I'm a cybersecurity developer out of Missouri, and I got into security because I genuinely enjoy figuring out how things break.",
    "Mostly I write Python, C, C++ and C#, with TypeScript for anything on the web. I've built everything from security scanners to Discord bots. I just like building useful things.",
    "I started a hosting service through Disutils Team, and in 2026 I spun that work out into WSLATL LLC, a hosting company that has been growing steadily since launch.",
    "Most of my focus right now is on VulnRadar, an open source web vulnerability scanner built the way I actually wanted a scanner to work.",
  ],
  now: [
    "Growing VulnRadar and its tools: the CLI, the Python SDK and the browser extension.",
    "Scaling WSLATL LLC.",
    "Shipping open source security tools and getting better at everything I do.",
  ],
  focus: [
    {
      title: "Vulnerability research",
      body: "I wanted to understand how things break. VulnRadar came out of that: a scanner that actually tells you something useful.",
      link: { label: "vulnradar.dev", href: "https://vulnradar.dev" },
    },
    {
      title: "Systems and web",
      body: "I go back and forth between C and C++ for low level work and Next.js for the web. I pick whatever gets the job done cleanly.",
      link: { label: "See projects", href: "/projects" },
    },
    {
      title: "Hosting",
      body: "Hosting started as a side service in the Disutils days. In 2026 it became WSLATL LLC.",
      link: { label: "WSLATL LLC", href: "/ventures/wslatl" },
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
  responseTime: "Usually within 24 hours.",
  updated: "2026-11-28",
}
