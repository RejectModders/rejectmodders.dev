// The start itself, run by scripts/update.mjs: recover from an unfinished
// update or a crash loop, check GitHub for a newer release and install it, and
// on a first start make the same clean install. Every option is passed in, so
// the tests can run it against a site folder, GitHub and npm of their own.
import { mkdirSync, readFileSync, rmSync } from "node:fs"
import { join } from "node:path"
import { filesIn, gitHub } from "./github.mjs"
import { backUp, keeper, npm, plainPath, readState, restore, writeRelease, writeState } from "./install.mjs"
import { isNewer, parseVersion } from "./tag.mjs"

const crashWindow = 15 * 60_000
const checkMs = 2 * 60_000

/** An error in words, with its cause, since fetch only says "fetch failed". @param {unknown} error @returns {string} */
const reason = (error) => {
  if (!(error instanceof Error)) return String(error)
  const cause = /** @type {{ code?: string, message?: string } | undefined} */ (error.cause)
  return cause ? `${error.message} (${cause.code ?? cause.message})` : error.message
}

/**
 * @typedef {{ tag: string, commit: string | null, files: string[] | null, at?: number }} Installed
 * @typedef {{
 *   installed: Installed | null,
 *   phase: "idle" | "swapping" | "installing" | "restoring",
 *   swap: { from: Installed, to: string, added: string[] } | null,
 *   starts: number[],
 *   failed: string[],
 *   lastCheck?: { at: string, result: string },
 * }} State
 */

/**
 * @param {{
 *   root: string,
 *   api: string,
 *   repo: string,
 *   token?: string,
 *   galleryDir?: string,
 *   env?: NodeJS.ProcessEnv,
 *   now?: () => number,
 *   log?: (line: string) => void,
 *   key: import("node:crypto").KeyObject,
 * }} options key is the release key; env, now and log are for the tests
 */
export async function run({ root, api, repo, token, galleryDir, env = process.env, now = Date.now, log = console.log, key }) {
  const say = (/** @type {string} */ line) => log(`[update] ${token ? line.replaceAll(token, "[token]") : line}`)
  const dir = join(root, ".update")
  const incoming = join(dir, "incoming")
  const keep = keeper(root, galleryDir)
  const npmEnv = { ...env, npm_config_cache: join(dir, "npm-cache"), npm_config_update_notifier: "false", npm_config_fund: "false" }
  const running = () => `v${JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version}`

  /** @type {State} */
  const state = { installed: null, phase: "idle", swap: null, starts: [], failed: [], ...readState(dir) }
  if (!Array.isArray(state.failed)) state.failed = []
  if (!Array.isArray(state.starts)) state.starts = []
  const save = () => writeState(dir, state)
  mkdirSync(dir, { recursive: true })
  // What a killed run may have left: a download and npm's cache.
  for (const leftover of [incoming, npmEnv.npm_config_cache]) rmSync(leftover, { recursive: true, force: true })

  async function build() {
    try {
      await npm(["ci", "--omit=dev", "--no-audit"], { cwd: root, env: npmEnv, minutes: 15 })
      say("installed the packages from the lockfile")
      await npm(["run", "build"], { cwd: root, env: npmEnv, minutes: 20 })
      say("built the site")
    } finally {
      rmSync(npmEnv.npm_config_cache, { recursive: true, force: true })
    }
  }

  async function rollBack() {
    const swap = state.swap
    if (!swap) {
      state.phase = "idle"
      return save()
    }
    state.phase = "restoring"
    state.failed = [...new Set([...state.failed, swap.to])]
    save()
    restore(root, swap.added, keep)
    say(`put the files of ${swap.from.tag} back and marked ${swap.to} failed`)
    try {
      await build()
    } catch (error) {
      say(`${swap.from.tag} did not build either: ${reason(error)}`)
    }
    Object.assign(state, { installed: swap.from, swap: null, starts: [], phase: "idle" })
    save()
  }

  /** The files of the release running, from state or else from its own signed tag. @param {ReturnType<typeof gitHub>} gh @param {string} current */
  async function runningFiles(gh, current) {
    if (state.installed?.tag === current && Array.isArray(state.installed.files)) return state.installed.files
    const entries = await gh.tree(await gh.signedTag(current))
    return entries.filter((entry) => entry.type === "blob").map((entry) => entry.path)
  }

  /** @returns {Promise<string>} what happened, for the log and the state file */
  async function update() {
    const current = running()
    const gh = gitHub({ api, repo, token, key, signal: AbortSignal.timeout(checkMs) })
    const tag = await gh.latest()
    if (!tag) return "no release on GitHub"
    if (!parseVersion(tag)) return `the latest release ${JSON.stringify(tag)} is not a vX.Y.Z tag, so it was not installed`
    if (!isNewer(tag, current)) return `${current} is up to date`
    if (state.failed.includes(tag)) return `${tag} failed before and is skipped (remove it from "failed" in .update/state.json to try again)`
    say(`found ${tag}, checking it`)
    const commit = await gh.signedTag(tag)
    say(`${tag} is signed with the release key and names commit ${commit.slice(0, 7)}`)
    await gh.onMain(tag, commit)
    say(`commit ${commit.slice(0, 7)} is on main`)
    const entries = await gh.tree(commit)
    const oldFiles = await runningFiles(gh, current)
    if (!oldFiles.every(plainPath)) throw new Error(`the file list of ${current} holds a path that is not plain`)

    rmSync(incoming, { recursive: true, force: true })
    await gitHub({ api, repo, token, key }).download(commit, incoming, entries)
    say("downloaded the release and matched every file to the commit")
    const version = JSON.parse(readFileSync(join(incoming, "package.json"), "utf8")).version
    if (`v${version}` !== tag) throw new Error(`package.json of ${tag} says ${JSON.stringify(String(version).slice(0, 40))}`)
    try {
      await npm(["audit", "--package-lock-only", "--audit-level=high"], { cwd: incoming, env: npmEnv, minutes: 2 })
    } catch (error) {
      throw new Error(`npm audit did not pass, so ${tag} waits for the next start: ${reason(error)}`)
    }
    say(`the lockfile of ${tag} has no high or critical advisory`)

    // The swap. Until state says "swapping" nothing in the site folder has changed.
    const newFiles = filesIn(incoming)
    state.swap = null
    save()
    const added = backUp(root, oldFiles, newFiles, keep)
    state.swap = { from: { tag: current, commit: state.installed?.commit ?? null, files: oldFiles }, to: tag, added }
    state.phase = "swapping"
    save()
    try {
      writeRelease(root, incoming, oldFiles, newFiles, keep)
      state.phase = "installing"
      save()
      say(`swapped the files of ${current} for ${tag}, the old ones are in .update/previous`)
      await build()
    } catch (error) {
      say(`${tag} did not install: ${reason(error)}`)
      await rollBack()
      return `${tag} failed, ${current} is back`
    } finally {
      rmSync(incoming, { recursive: true, force: true })
    }
    Object.assign(state, { installed: { tag, commit, files: newFiles, at: now() }, phase: "idle", starts: [now()] })
    save()
    return `installed ${tag}`
  }

  // A kill while files were in flux: the old version comes back first.
  if (state.phase !== "idle") {
    say(`the update to ${state.swap?.to ?? "a new release"} did not finish, going back`)
    await rollBack()
  } else if (state.swap && state.installed?.tag === state.swap.to && now() - (state.installed.at ?? 0) < crashWindow) {
    state.starts = [...state.starts, now()].filter((at) => now() - at < crashWindow)
    save()
    if (state.starts.length >= 3) {
      say(`${state.swap.to} started ${state.starts.length} times within 15 minutes of its install, going back`)
      await rollBack()
    }
  }

  let result = ""
  try {
    result = await update()
  } catch (error) {
    result = `no update: ${reason(error)}`
    rmSync(incoming, { recursive: true, force: true })
  }
  say(result)
  state.lastCheck = { at: new Date(now()).toISOString(), result }
  save()

  // The first start under the updater, or after a release was put in by hand:
  // the same clean install an update gets.
  const current = running()
  if (state.installed?.tag !== current) {
    say(`first start of ${current} under the updater, installing the packages and building`)
    try {
      await build()
      Object.assign(state, { installed: { tag: current, commit: null, files: null }, swap: null, starts: [] })
      save()
    } catch (error) {
      say(`the clean install failed: ${reason(error)}`)
    }
  }
}
