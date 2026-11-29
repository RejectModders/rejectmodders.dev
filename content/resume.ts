import type { Resume } from "./schema"

// The resume page and the Browser app both draw this record. Only public
// facts: no phone number, postal address or personal email.
export const resume: Resume = {
  headline: "Hosting company founder, web developer and DevOps",
  summary:
    "Hosting company owner and web developer who builds, deploys and supports real products. Founder of WSLATL LLC, which sells VPS, dedicated servers and game hosting, and creator of VulnRadar, a web vulnerability scanner at vulnradar.dev. Works across Linux servers, Laravel and Next.js development, databases and customer support, backed by cybersecurity coursework at Moberly Area Community College. Open to a wide range of roles, from IT and web development to support and operations.",
  experience: [
    {
      title: "Founder and owner",
      org: "WSLATL LLC, Missouri",
      period: "2026 to present",
      href: "https://wslatl.com",
      bullets: [
        "Own and run a hosting company selling VPS, dedicated servers and game server hosting",
        "Designed and built the billing and client panel in Laravel (PHP 8.4, Livewire, PostgreSQL, Redis), covering invoices, payments, credits, refunds, support tickets and a client portal",
        "Built a role based permission system with 85 permissions across staff roles such as admin and billing manager",
        "Connecting the storefront to VirtFusion so customer servers are provisioned automatically",
        "Deploy and troubleshoot game servers on Pterodactyl, including Minecraft, FiveM and ARK: Survival Ascended",
        "Ship versioned releases gated by code style checks and a full automated test suite",
        "Handle customer support, billing questions and refunds, and set up the company phone line with a menu for technical support and billing",
        "Manage the business side, including Missouri LLC filings and federal EIN registration",
      ],
    },
    {
      title: "Online grocery pickup associate",
      org: "Walmart",
      period: "April 2026 to present",
      bullets: [
        "Pick, stage and dispense online grocery orders accurately and on time",
        "Use handheld scanners and store systems to track orders and inventory",
        "Serve customers directly at pickup and keep the staging area clean and organized",
      ],
    },
    {
      title: "DevOps",
      org: "Ignited Hosting",
      period: "2024 to 2025",
      bullets: [
        "Owned the company's infrastructure end to end, from server setup to day to day upkeep",
        "Ran the support team side as well, handling customer tickets and keeping staff tools working",
        "Built a staff dashboard in React with ticket, user and server management views, light and dark modes and session based login",
      ],
    },
  ],
  projects: [
    {
      title: "VulnRadar",
      org: "Creator and developer",
      period: "February 2026 to present",
      href: "https://vulnradar.dev",
      bullets: [
        "Build and maintain a web vulnerability scanner with a companion command line tool",
        "Designed, built and host the vulnradar.dev website on a self managed Linux server",
        "Manage OAuth sign in, npm packages, the GitHub organization and the project's social media accounts",
      ],
    },
    {
      title: "rejectmodders.dev",
      org: "Personal site, Next.js",
      period: "",
      href: "https://rejectmodders.dev",
      bullets: [
        "A portfolio built as an interactive desktop, with a window manager, a working terminal and games",
        "Designed to work on both desktop and mobile screens",
      ],
    },
    {
      title: "Disutils Team",
      org: "Owner and developer, Discord bots in Python",
      period: "2024 to 2025",
      href: "https://github.com/disutils",
      bullets: [
        "Led a team that built free Discord bots for music, games with an in server economy and server utilities",
        "Built and launched the team website in October 2024 and later redesigned its interface",
        "Worked with disckit, the team's open source Python toolkit for Discord bots",
      ],
    },
    {
      title: "Self hosted services",
      org: "Docker and PostgreSQL",
      period: "",
      bullets: ["Run a Zipline file sharing server with Docker Compose, PostgreSQL and Discord OAuth login"],
    },
  ],
  education: [
    { title: "Cybersecurity coursework (online)", org: "Moberly Area Community College", period: "September 2025 to May 2026" },
    { title: "High school diploma", org: "", period: "2025" },
  ],
  certifications: ["Microsoft Office Specialist", "Driver's license"],
  updated: "2026-11-28",
}
