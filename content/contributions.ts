import type { Contribution } from "./schema"

// Merged pull requests to projects outside my own accounts and orgs.
export const contributions: Contribution[] = [
  {
    repo: "is-a-dev/register",
    href: "https://github.com/is-a-dev/register",
    summary: "Free subdomains for developers. Registered and updated my own records.",
    pulls: [
      { title: "Create _discord.rejectmodders.json", href: "https://github.com/is-a-dev/register/pull/22028", merged: "2025-04-13" },
      { title: "Vercel and cname added", href: "https://github.com/is-a-dev/register/pull/21218", merged: "2025-03-17" },
      { title: "Create rejectmodders.json", href: "https://github.com/is-a-dev/register/pull/21119", merged: "2025-03-13" },
    ],
  },
  {
    repo: "DarrenOfficial/lavalink-list",
    href: "https://github.com/DarrenOfficial/lavalink-list",
    summary: "A public list of Lavalink servers for music bots. Kept the node lists current.",
    pulls: [
      { title: "Update lavalink-with-ssl.md", href: "https://github.com/DarrenOfficial/lavalink-list/pull/679", merged: "2025-03-31" },
      { title: "Update lavalink-without-ssl.md", href: "https://github.com/DarrenOfficial/lavalink-list/pull/678", merged: "2025-03-31" },
      { title: "Update lavalink-without-ssl.md", href: "https://github.com/DarrenOfficial/lavalink-list/pull/672", merged: "2025-03-28" },
      { title: "Update lavalink-with-ssl.md", href: "https://github.com/DarrenOfficial/lavalink-list/pull/664", merged: "2025-03-21" },
    ],
  },
  {
    repo: "AjieDev/lavalink-list",
    href: "https://github.com/AjieDev/lavalink-list",
    summary: "Another Lavalink server list. Updated its nodes file.",
    pulls: [{ title: "Update nodes.json", href: "https://github.com/AjieDev/lavalink-list/pull/22", merged: "2025-03-01" }],
  },
  {
    repo: "dbcaa/dbcaa",
    href: "https://github.com/dbcaa/dbcaa",
    summary: "A friend's profile repository. Cleaned up and rewrote the README.",
    pulls: [
      { title: "Update README.md", href: "https://github.com/dbcaa/dbcaa/pull/4", merged: "2025-02-21" },
      { title: "Update README.md", href: "https://github.com/dbcaa/dbcaa/pull/3", merged: "2025-02-21" },
      { title: "Update README.md", href: "https://github.com/dbcaa/dbcaa/pull/2", merged: "2025-02-21" },
      { title: "Update and rename readme.md to README.md", href: "https://github.com/dbcaa/dbcaa/pull/1", merged: "2025-02-21" },
    ],
  },
  {
    repo: "pelican/docs",
    href: "https://github.com/pelican/docs",
    summary: "Documentation for the Pelican game server panel. Updated the comparison page.",
    pulls: [{ title: "Update comparison.mdx", href: "https://github.com/pelican/docs/pull/100", merged: "2025-01-06" }],
  },
  {
    repo: "JetBrains/swot",
    href: "https://github.com/JetBrains/swot",
    summary: "JetBrains' list of academic email domains. Added an entry.",
    pulls: [{ title: "Add files via upload", href: "https://github.com/JetBrains/swot/pull/20545", merged: "2024-04-08" }],
  },
]
