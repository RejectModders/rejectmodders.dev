// Types for every record under content/. Pages, the sitemap, the launcher,
// the file system and the terminal all read these records through
// lib/registry.ts, so a fact is written once.

import type { IconName } from "@/os/icons"

/** Calendar date, YYYY-MM-DD. Used for sitemap lastmod, never build time. */
export type IsoDate = `${number}-${number}-${number}`

export interface ExternalLink {
  label: string
  href: string
}

export interface FocusArea {
  title: string
  body: string
  link: ExternalLink
}

export interface Pastime {
  title: string
  body: string
  link?: ExternalLink
}

/** Public totals, true on the date they carry. */
export interface Numbers {
  asOf: string
  codingHours: string
  /** Hours tracked per language, rounded. */
  languageHours: { name: string; hours: string }[]
  contributions: string
}

export interface Profile {
  name: string
  alternateName: string
  role: string
  /** One line under the name on Home. */
  tagline: string
  location: { region: string; country: string; display: string }
  email: string
  status: { label: string; detail: string }
  languages: string[]
  bio: string[]
  now: string[]
  /** What I do away from work. */
  offTheClock: Pastime[]
  numbers: Numbers
  focus: FocusArea[]
  links: {
    github: string
    discord: string
    wakatime: string
    site: string
    repo: string
  }
  /** Where else to find me, in the order shown. */
  socials: Social[]
  responseTime: string
  updated: IsoDate
}

export interface Social {
  label: string
  handle: string
  href: string
  /** A sentence or two shown beside the link. */
  note?: string
}

export interface TimelineEntry {
  period: string
  title: string
  body: string
  /** Internal URL the entry points to, checked by the loader. */
  href?: string
}

export type ProjectStatus = "active" | "released" | "maintained" | "archived"
export type ProjectCategory = "security" | "hosting" | "web" | "discord" | "games"

export interface PackageRef {
  registry: "npm" | "PyPI"
  name: string
  version: string
  href: string
}

export interface Project {
  slug: string
  name: string
  summary: string
  description: string[]
  highlights: string[]
  category: ProjectCategory
  status: ProjectStatus
  languages: string[]
  license?: string
  started: string
  venture?: string
  links: { repo?: string; live?: string; docs?: string }
  packages?: PackageRef[]
  featured?: boolean
  updated: IsoDate
}

export interface Venture {
  slug: string
  name: string
  role: string
  period: string
  current: boolean
  summary: string
  description: string[]
  links: ExternalLink[]
  updated: IsoDate
}

export type SkillLevel = "daily" | "comfortable" | "working" | "learning"

export interface Skill {
  name: string
  level?: SkillLevel
  /** Project slugs that show the skill in use. */
  evidence?: string[]
}

export interface SkillGroup {
  title: string
  summary: string
  skills: Skill[]
}

export interface PullRequest {
  title: string
  href: string
  merged: IsoDate
}

export interface Contribution {
  repo: string
  href: string
  summary: string
  pulls: PullRequest[]
}

export interface Hire {
  status: string
  summary: string
  roles: string[]
  strengths: string[]
  howToReach: string
  updated: IsoDate
}

export interface ResumeEntry {
  title: string
  org: string
  /** Empty when the entry has no dates. */
  period: string
  href?: string
  bullets?: string[]
}

export interface Resume {
  headline: string
  summary: string
  experience: ResumeEntry[]
  projects: ResumeEntry[]
  education: ResumeEntry[]
  certifications: string[]
  updated: IsoDate
}

export type GameSlug =
  | "minesweeper" | "snake" | "tic-tac-toe" | "2048" | "pong" | "memory-match" | "simon-says"
  | "math-sprint" | "sudoku" | "fifteen" | "lights-out" | "make-24"

export interface Game {
  slug: GameSlug
  /** Name of a pixel icon in os/icons.tsx. */
  icon: IconName
  kind: "arcade" | "puzzle"
  /** Preferred window size on the desktop, in pixels. */
  size: [number, number]
  name: string
  summary: string
  howToPlay: string
  keyboard: string
  touch: string
  updated: IsoDate
}

/** Public fields only. Email and Discord ids never reach the site. */
export interface Friend {
  name: string
  isGF: boolean
  github: string | null
  twitter: string | null
  website: string | null
  youtube: string | null
  avatar: string | null
}
