// node scripts/update.mjs, at the head of the startup line:
//
//   node scripts/update.mjs ; node node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${SERVER_PORT}
//
// Before the site starts, installs GitHub's latest release if it passes every
// check: a vX.Y.Z tag newer than the version running and not failed before,
// signed with the owner's key (checked here, not only by GitHub) with the
// commit's tree in its signed text, on main, a download whose files are that
// tree, and a lockfile with no high or critical advisory. Then it swaps the
// files, runs npm ci --omit=dev and builds. A failed build, a kill halfway, or
// three starts within 15 minutes of an install put the old version back. It
// exits with code 0 whatever happens here, and the `;` in the startup line
// starts the site even if node itself fails. See docs/deployment.md.
import { join } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("..", import.meta.url))
let hide = (/** @type {string} */ text) => text

try {
  // Imported here rather than at the top, so a damaged or half-written updater is caught below.
  const { releaseSource } = await import("./update/github.mjs")
  const { readSettings, run } = await import("./update/run.mjs")
  const { readReleaseKey } = await import("./update/tag.mjs")
  const { env, token, galleryDir, secrets, note } = await readSettings(root)
  if (token) hide = (text) => text.replaceAll(token, "[token]")
  if (note) console.log(`[update] ${note}`)
  await run({ root, ...releaseSource, token, secrets, galleryDir, env, key: readReleaseKey(join(root, "scripts", "update", "release-key.pem")) })
} catch (error) {
  console.log(`[update] stopped: ${hide(error instanceof Error ? error.message : String(error)).replaceAll(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ")}`)
}
// Open connections must not hold the site back.
process.exit(0)
