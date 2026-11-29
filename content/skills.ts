import type { SkillGroup, SkillLevel } from "./schema"

export const levelLabels: Record<SkillLevel, string> = {
  daily: "Daily driver",
  comfortable: "Comfortable",
  working: "Working knowledge",
  learning: "Learning",
}

// Levels replace the old self rated percentages. Skills listed only on the
// GitHub profile carry no level, just the projects that use them.
export const skillGroups: SkillGroup[] = [
  {
    title: "Languages",
    summary: "Python first, then whatever the job needs.",
    skills: [
      { name: "Python", level: "daily", evidence: ["zero-trace", "disckit", "python-sdk", "flappy-bird"] },
      { name: "JavaScript", level: "comfortable", evidence: ["vulnradar-cli"] },
      { name: "TypeScript", level: "comfortable", evidence: ["vulnradar", "vulnradar-extension", "rejectmodders-dev"] },
      { name: "SQL", level: "comfortable" },
      { name: "C and C++", level: "working" },
      { name: "Bash", level: "working" },
      { name: "C#", level: "learning" },
    ],
  },
  {
    title: "Security",
    summary: "Networking, traffic analysis, hardening and monitoring.",
    skills: [
      { name: "Web vulnerability scanning", level: "comfortable", evidence: ["vulnradar", "vulnradar-cli", "zero-trace"] },
      { name: "Hardening and monitoring", level: "comfortable" },
      { name: "Networking and traffic analysis", level: "comfortable" },
    ],
  },
  {
    title: "Platforms and tools",
    summary: "The things I use every day to ship.",
    skills: [
      { name: "Git and GitHub", level: "daily" },
      { name: "Discord bots", level: "daily", evidence: ["disckit", "dismusic"] },
      { name: "Linux", level: "comfortable" },
      { name: "Docker" },
    ],
  },
  {
    title: "Web and data",
    summary: "From the GitHub profile: what the web projects are built with.",
    skills: [
      { name: "React and Next.js", evidence: ["vulnradar", "rejectmodders-dev"] },
      { name: "Node.js and Express", evidence: ["vulnradar-cli"] },
      { name: "HTML and CSS" },
      { name: "FastAPI" },
      { name: "Tailwind CSS" },
      { name: "PostgreSQL, SQLite, MongoDB, Redis" },
    ],
  },
]
