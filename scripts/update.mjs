// node scripts/update.mjs, at the head of the startup line:
//
//   node scripts/update.mjs && node node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${SERVER_PORT}
//
// Before the site starts, installs GitHub's latest release if it passes every
// check: a vX.Y.Z tag newer than the version running and not failed before,
// signed with the owner's key (checked here, not only by GitHub), on main, a
// download that matches the commit file by file, and a lockfile with no high
// or critical advisory. Then it swaps the files, runs npm ci --omit=dev and
// builds. A failed build, a kill halfway, or three starts within 15 minutes of
// an install put the old version back. It always exits with code 0: a failed
// check must never keep the site from starting. See docs/deployment.md.
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { parseEnv } from "node:util"
import { run } from "./update/run.mjs"
import { readReleaseKey } from "./update/tag.mjs"

const root = fileURLToPath(new URL("..", import.meta.url))

// GITHUB_TOKEN and GALLERY_DIR as Next.js sees them: the environment first, then the .env files in its order.
const settings = { GITHUB_TOKEN: process.env.GITHUB_TOKEN, GALLERY_DIR: process.env.GALLERY_DIR }
for (const name of [".env.production.local", ".env.local", ".env.production", ".env"]) {
  let parsed = {}
  try {
    parsed = parseEnv(readFileSync(join(root, name), "utf8"))
  } catch {
    continue
  }
  for (const key of /** @type {(keyof typeof settings)[]} */ (Object.keys(settings))) settings[key] ||= /** @type {Record<string, string>} */ (parsed)[key]
}
const token = settings.GITHUB_TOKEN || undefined

try {
  await run({
    root,
    api: "https://api.github.com",
    repo: "RejectModders/rejectmodders.dev",
    token,
    galleryDir: settings.GALLERY_DIR || undefined,
    key: readReleaseKey(join(root, "scripts", "update", "release-key.pem")),
  })
} catch (error) {
  const line = error instanceof Error ? error.message : String(error)
  console.log(`[update] stopped: ${token ? line.replaceAll(token, "[token]") : line}`)
}
// Open connections must not hold the site back.
process.exit(0)
