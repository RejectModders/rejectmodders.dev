import type { SkillGroup, SkillLevel } from "./schema"

export const levelLabels: Record<SkillLevel, string> = {
  daily: "Daily driver",
  comfortable: "Comfortable",
  working: "Working knowledge",
  learning: "Learning",
}

export const skillGroups: SkillGroup[] = [
  {
    title: "Servers and hosting",
    summary: "Setting machines up and keeping them running.",
    skills: [
      { name: "Linux server administration", level: "comfortable", evidence: ["vulnradar", "zipline"] },
      { name: "VPS and dedicated server setup", evidence: ["wslatl-com"] },
      { name: "VirtFusion", evidence: ["wslatl-billing"] },
      { name: "Pterodactyl and Wings" },
      { name: "Docker and Docker Compose", evidence: ["zipline"] },
      { name: "PHP-FPM", evidence: ["wslatl-billing"] },
    ],
  },
  {
    title: "Web development",
    summary: "What the sites, panels and bots are built with.",
    skills: [
      { name: "PHP", evidence: ["wslatl-billing"] },
      { name: "Laravel", evidence: ["wslatl-billing"] },
      { name: "Livewire", evidence: ["wslatl-billing"] },
      { name: "JavaScript", level: "comfortable", evidence: ["vulnradar-cli"] },
      { name: "TypeScript", level: "comfortable", evidence: ["vulnradar", "vulnradar-extension", "rejectmodders-dev"] },
      { name: "React and Next.js", evidence: ["vulnradar", "rejectmodders-dev"] },
      { name: "HTML and CSS", evidence: ["rejectmodders-dev"] },
      { name: "Node.js and npm", evidence: ["vulnradar-cli"] },
      { name: "Python and discord.py", level: "daily", evidence: ["disckit", "python-sdk", "zero-trace", "flappy-bird"] },
    ],
  },
  {
    title: "Databases",
    summary: "Where the data lives.",
    skills: [
      { name: "PostgreSQL", evidence: ["wslatl-billing", "zipline"] },
      { name: "Redis", evidence: ["wslatl-billing"] },
      { name: "SQL", level: "comfortable" },
    ],
  },
  {
    title: "Security",
    summary: "Scanning, sign in, permissions and the network underneath.",
    skills: [
      { name: "Web vulnerability scanning", level: "comfortable", evidence: ["vulnradar", "vulnradar-cli", "zero-trace"] },
      { name: "OAuth sign in", evidence: ["vulnradar", "zipline"] },
      { name: "Role based access control", evidence: ["wslatl-billing"] },
      { name: "Networking basics", level: "comfortable" },
      { name: "Hardening and monitoring", level: "comfortable" },
    ],
  },
  {
    title: "Developer tools",
    summary: "The things I use to ship.",
    skills: [
      { name: "Git and GitHub", level: "daily" },
      { name: "Automated testing", evidence: ["wslatl-billing"] },
      { name: "Code style checks with Laravel Pint", evidence: ["wslatl-billing"] },
      { name: "Versioned releases", evidence: ["wslatl-com", "vulnradar"] },
      { name: "C and C++", level: "working" },
      { name: "Bash", level: "working" },
      { name: "C#", level: "learning" },
    ],
  },
  {
    title: "Business and support",
    summary: "The part that keeps customers happy.",
    skills: [
      { name: "Customer support and tickets", evidence: ["wslatl-billing"] },
      { name: "Billing and invoicing", evidence: ["wslatl-billing"] },
      { name: "Phone system setup" },
      { name: "Microsoft Office and Excel" },
    ],
  },
]
