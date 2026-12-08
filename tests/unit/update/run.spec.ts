// The whole start: a site folder at v1.0.0, GitHub with a signed v1.1.0, and
// a registry, all on this machine. npm ci, npm audit and the build really run.
import { expect, test } from "@playwright/test"
import { spawn, spawnSync } from "node:child_process"
import fs, { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs"
import { syncBuiltinESMExports } from "node:module"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { filesIn } from "../../../scripts/update/github.mjs"
import { backUp, keeper, writeRelease } from "../../../scripts/update/install.mjs"
import { processStart, run, takeLock } from "../../../scripts/update/run.mjs"
import { archiveOf, commitOf, fakeGitHub, fakeRegistry, releaseMessage, tagText, throwawayKey, type Files, type Release } from "./helpers"

// On a busy Windows machine a connection to 127.0.0.1 now and then times out
// (ETIMEDOUT), which the updater rightly takes as "no update". Those runs go again.
test.describe.configure({ mode: "serial", retries: 2 })
test.setTimeout(300_000)

const repo = "RejectModders/rejectmodders.dev"
const token = "test-token-value-0123456789"
const secret = "env-value-that-must-never-be-logged"
const key = throwawayKey()
const minute = 60_000
const hour = 60 * minute
const down = "http://127.0.0.1:9"
// Characters a terminal or an editor could take as commands or reordering.
const unsafe = /[\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/
let registry: Awaited<ReturnType<typeof fakeRegistry>>
let root = ""

test.beforeAll(async () => {
  registry = await fakeRegistry()
})
test.afterAll(() => registry.close())
test.afterEach(() => {
  registry.state.packagesDown = false
  rmSync(root, { recursive: true, force: true })
})

// Fails or kills the updater on purpose when the test says so, then leaves a build marker.
const buildScript = `import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
const { version } = JSON.parse(readFileSync("package.json", "utf8"))
if (version === process.env.UPDATE_TEST_KILL) {
  process.kill(Number(process.env.UPDATE_TEST_PID), "SIGKILL")
  process.exit(1)
}
if (version === process.env.UPDATE_TEST_FAIL) {
  // A folder where a saved file must go back makes going back fail too, as a full disk would.
  if (process.env.UPDATE_TEST_BLOCK) mkdirSync(process.env.UPDATE_TEST_BLOCK, { recursive: true })
  console.error(process.env.UPDATE_TEST_SAY ?? "")
  console.error("the build failed on purpose")
  process.exit(1)
}
if (process.env.UPDATE_TEST_MARK) writeFileSync(process.env.UPDATE_TEST_MARK, version)
mkdirSync(".next", { recursive: true })
writeFileSync(".next/BUILD_ID", version)
`

function filesOf(version: string, extra: Files): Files {
  return { ...registry.project(version), "build.mjs": buildScript, "app/page.txt": `page of ${version}\n`, ".env.example": "EXAMPLE=1\n", ...extra }
}
const oldFiles = () => filesOf("1.0.0", { "app/old-only.txt": "only in 1.0.0\n" })
const newFiles = () => filesOf("1.1.0", { "app/new-only.txt": "only in 1.1.0\n", "lib/deep/new.txt": "new folder\n" })

function write(path: string, content: string | Buffer) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
}

/** A site folder at v1.0.0, with what lives beside a release: settings, photos, a stray install. With state, it was installed and built by the updater. */
function makeRoot({ withState = false } = {}) {
  root = mkdtempSync(join(tmpdir(), "update-run-"))
  for (const [path, content] of Object.entries(oldFiles())) write(join(root, path), content)
  write(join(root, ".env"), `GITHUB_TOKEN=${token}\nSECRET=${secret}\n`)
  write(join(root, ".env.example"), "LOCAL=changed by the owner\n")
  write(join(root, "gallery", "photo.jpg"), "photo")
  write(join(root, "notes.txt"), "in neither release")
  write(join(root, "node_modules", "stray", "index.js"), "left by a root npm install")
  write(join(root, "node_modules", "dev-pkg", "package.json"), "{}")
  write(join(root, "empty.npmrc"), "")
  if (withState) {
    write(join(root, ".next", "BUILD_ID"), "1.0.0")
    const state = { installed: { tag: "v1.0.0", commit: null, files: Object.keys(oldFiles()) }, phase: "idle", swap: null, starts: [], failed: [] }
    write(join(root, ".update", "state.json"), JSON.stringify(state))
  }
}

/** Every file a release or the owner put there, by content. */
function snapshot() {
  const out: Record<string, string> = {}
  for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name).slice(root.length + 1).replaceAll("\\", "/")
    if (entry.isFile() && !/^(node_modules|\.next|\.update)\//.test(path)) out[path] = readFileSync(join(root, path), "utf8")
  }
  return out
}

const read = (path: string) => readFileSync(join(root, path), "utf8")
const state = () => JSON.parse(read(".update/state.json"))
const version = () => JSON.parse(read("package.json")).version
const modules = () => readdirSync(join(root, "node_modules")).toSorted()
const npmEnv = (extra: Record<string, string> = {}) => ({
  ...process.env,
  npm_config_registry: `${registry.at}/`,
  npm_config_userconfig: join(root, "empty.npmrc"),
  npm_config_fetch_retries: "0",
  ...extra,
})
/** An environment with only what node needs to run, as on a server with no settings. */
const cleanEnv = () => Object.fromEntries(["PATH", "Path", "SystemRoot"].flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : []))) as NodeJS.ProcessEnv
// The real scripts/update.mjs in a child must not reach GitHub: fetch fails at once, and a dead proxy on 127.0.0.1 backs that up.
const noNetwork = 'data:text/javascript,globalThis.fetch = () => Promise.reject(new Error("no network in this test"))'
const offline = () => ({ ...cleanEnv(), HTTPS_PROXY: down, HTTP_PROXY: down, NODE_USE_ENV_PROXY: "1", npm_config_registry: `${down}/`, npm_config_offline: "true" })
/** Every *.update-new left anywhere in the site folder. */
const leftovers = () =>
  readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.name.endsWith(".update-new"))
    .map((entry) => entry.name)

async function github(latest: string | null, releases?: Release[]) {
  return fakeGitHub(
    repo,
    releases ?? [
      { tag: "v1.0.0", files: oldFiles(), signer: key.privateKey },
      { tag: "v1.1.0", files: newFiles(), signer: key.privateKey },
    ],
    latest,
  )
}

async function start(api: string, { env = npmEnv(), now = Date.now(), free }: { env?: NodeJS.ProcessEnv; now?: number; free?: (path: string) => number } = {}) {
  const lines: string[] = []
  await run({ root, api, repo, token, secrets: [secret], key: key.publicKey, env, now: () => now, log: (line) => void lines.push(line), free })
  return lines
}

/** The start in a process of its own, which the build kills at version kill. */
async function startKilled(api: string, kill: string) {
  const child = spawn(
    process.execPath,
    [
      "--input-type=module",
      "-e",
      `import { createPublicKey } from "node:crypto"
       import { run } from ${JSON.stringify(pathToFileURL(join(process.cwd(), "scripts", "update", "run.mjs")).href)}
       const options = JSON.parse(process.env.UPDATE_TEST_OPTIONS)
       await run({ ...options, key: createPublicKey(options.key), env: { ...options.env, UPDATE_TEST_PID: String(process.pid) } })`,
    ],
    {
      env: {
        ...process.env,
        UPDATE_TEST_OPTIONS: JSON.stringify({ root, api, repo, token, key: key.publicKey.export({ type: "spki", format: "pem" }), env: npmEnv({ UPDATE_TEST_KILL: kill }) }),
      },
      stdio: "ignore",
    },
  )
  const exit = await new Promise<{ code: number | null; signal: string | null }>((done) => child.on("close", (code, signal) => done({ code, signal })))
  expect(exit.code === 0 && exit.signal === null).toBe(false)
}

function expectNoSecrets(lines: string[]) {
  const text = lines.join("\n") + read(".update/state.json")
  expect(text).not.toContain(token)
  expect(text).not.toContain(secret)
}

/** No node_modules other than the root's own, anywhere in the folder. */
function strayModules() {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name === "node_modules")
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => path !== join(root, "node_modules") && !path.startsWith(join(root, "node_modules") + "\\") && !path.startsWith(join(root, "node_modules") + "/"))
}

test("a signed release on main is installed in place, with nothing stale left", async () => {
  makeRoot()
  const fake = await github("v1.1.0")
  const lines = await start(fake.api)
  await fake.close()

  expect(lines.at(-1)).toBe("[update] installed v1.1.0")
  expect(version()).toBe("1.1.0")
  expect(read("app/page.txt")).toBe("page of 1.1.0\n")
  expect(read("lib/deep/new.txt")).toBe("new folder\n")
  expect(existsSync(join(root, "app/old-only.txt"))).toBe(false)
  expect(read(".next/BUILD_ID")).toBe("1.1.0")
  // Production packages only, from the lockfile, and nothing a stray install left.
  expect(modules()).toEqual([".package-lock.json", "prod-pkg"])
  expect(strayModules()).toEqual([])
  expect(existsSync(join(root, ".update", "incoming"))).toBe(false)
  expect(existsSync(join(root, ".update", "npm-cache"))).toBe(false)
  expect(existsSync(join(root, ".update", "lock"))).toBe(false)
  // Never touched.
  expect(read(".env")).toBe(`GITHUB_TOKEN=${token}\nSECRET=${secret}\n`)
  expect(read(".env.example")).toBe("LOCAL=changed by the owner\n")
  expect(read("gallery/photo.jpg")).toBe("photo")
  expect(read("notes.txt")).toBe("in neither release")
  // The old files are kept for a rollback; the running version's file list came from its own signed tree.
  expect(read(".update/previous/app/old-only.txt")).toBe("only in 1.0.0\n")
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.1.0", commit: commitOf("v1.1.0") }, failed: [] })
  expect(fake.seen.some((request) => request.path.includes("/git/commits/"))).toBe(false)
  expect(fake.downloadsSeen.map((request) => request.authorization)).toEqual([undefined])
  expectNoSecrets(lines)
})

test("three quick starts within 15 minutes of an install put the old version back, held for a later try", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  const t0 = Date.now()
  await start(fake.api, { now: t0 })
  expect(version()).toBe("1.1.0")
  await start(fake.api, { now: t0 + minute })
  expect(version()).toBe("1.1.0")
  const lines = await start(fake.api, { now: t0 + 2 * minute })
  expect(lines.join("\n")).toContain("v1.1.0 started 3 times in quick succession within 15 minutes of its install, going back")
  expect(snapshot()).toEqual(before)
  // node_modules and .next of 1.0.0 come back as they were, with no npm ci and no build.
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual(["dev-pkg", "stray"])
  expect(lines.join("\n")).not.toContain("installed the packages")
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: [], held: { "v1.1.0": { tries: 1 } } })
  const again = await start(fake.api, { now: t0 + 3 * minute })
  expect(again.join("\n")).toContain("v1.1.0 was rolled back and waits until")
  expect(version()).toBe("1.0.0")
  // Some hours later it is tried again.
  const later = await start(fake.api, { now: t0 + 7 * hour })
  await fake.close()
  expect(later.at(-1)).toBe("[update] installed v1.1.0")
  // The hold stays until the 15 minutes after the install pass without a crash loop.
  expect(state().held).toMatchObject({ "v1.1.0": { tries: 1 } })
  await start(fake.api, { now: t0 + 7 * hour + 16 * minute })
  expect(state().held).toEqual({})
})

test("restarts asked for in the admin are not counted as crashes", async () => {
  makeRoot({ withState: true })
  const fake = await github("v1.1.0")
  const t0 = Date.now()
  const restartAt = (at: number) => write(join(root, ".update", "restart.json"), JSON.stringify({ at }))
  await start(fake.api, { now: t0 })
  restartAt(t0 + minute - 5000)
  const first = await start(fake.api, { now: t0 + minute })
  expect(first.join("\n")).toContain("the restart asked for in the admin")
  restartAt(t0 + 11 * minute - 5000)
  await start(fake.api, { now: t0 + 11 * minute })
  expect(version()).toBe("1.1.0")
  // The same restart explains one start only: crashes after it still count.
  await start(fake.api, { now: t0 + 12 * minute })
  await start(fake.api, { now: t0 + 12 * minute + 10_000 })
  expect(version()).toBe("1.1.0")
  const lines = await start(fake.api, { now: t0 + 12 * minute + 20_000 })
  await fake.close()
  expect(lines.join("\n")).toContain("started 3 times in quick succession within 15 minutes")
  expect(version()).toBe("1.0.0")
  expect(state().failed).toEqual([])
})

test("a release that keeps crashing is marked failed at its third rollback, not installed again for ever", async () => {
  makeRoot({ withState: true })
  const fake = await github("v1.1.0")
  const t0 = Date.now()
  for (const [round, at] of [
    [1, t0],
    [2, t0 + 6 * hour + 15 * minute],
    [3, t0 + 12 * hour + 30 * minute],
  ]) {
    expect((await start(fake.api, { now: at })).at(-1), `round ${round}`).toBe("[update] installed v1.1.0")
    await start(fake.api, { now: at + 20_000 })
    const back = await start(fake.api, { now: at + 40_000 })
    expect(back.join("\n")).toContain("started 3 times in quick succession")
    expect(version()).toBe("1.0.0")
    expect(state().held["v1.1.0"]?.tries).toBe(round < 3 ? round : undefined)
  }
  expect(state().failed).toEqual(["v1.1.0"])
  const later = await start(fake.api, { now: t0 + 30 * hour })
  await fake.close()
  expect(later.at(-1)).toContain("v1.1.0 failed before and is skipped")
  expect(version()).toBe("1.0.0")
})

test("restarts minutes apart within the 15 minutes are not a crash loop", async () => {
  makeRoot({ withState: true })
  const t0 = Date.now()
  // Held from an earlier rollback whose wait is over.
  write(join(root, ".update", "state.json"), JSON.stringify({ ...state(), held: { "v1.1.0": { until: t0 - minute, tries: 1 } } }))
  const fake = await github("v1.1.0")
  await start(fake.api, { now: t0 })
  // Restarts from the panel, and one crash soon after the last of them.
  for (const at of [10 * minute, 14 * minute, 14 * minute + 20_000]) await start(fake.api, { now: t0 + at })
  expect(version()).toBe("1.1.0")
  expect(state().held).toMatchObject({ "v1.1.0": { tries: 1 } })
  await start(fake.api, { now: t0 + 16 * minute })
  await fake.close()
  expect(version()).toBe("1.1.0")
  expect(state()).toMatchObject({ swap: null, held: {}, failed: [] })
})

test("restarts after the 15 minutes leave the new version alone and drop what was kept to go back", async () => {
  makeRoot({ withState: true })
  const fake = await github("v1.1.0")
  const t0 = Date.now()
  await start(fake.api, { now: t0 })
  expect(existsSync(join(root, ".update", "previous-node_modules"))).toBe(true)
  await start(fake.api, { now: t0 + 16 * minute })
  await start(fake.api, { now: t0 + 17 * minute })
  await fake.close()
  expect(version()).toBe("1.1.0")
  expect(state().failed).toEqual([])
  expect(state().swap).toBeNull()
  expect(existsSync(join(root, ".update", "previous-node_modules"))).toBe(false)
  expect(existsSync(join(root, ".update", "previous-.next"))).toBe(false)
})

test("a failed build puts the old version back, node_modules and .next included, and marks the tag failed", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  // A panel variable reaches npm; a build that prints it must not put it in the console.
  const panelSecret = "panel-secret-value-0123456789"
  const env = npmEnv({ UPDATE_TEST_FAIL: "1.1.0", UPDATE_TEST_SAY: `printed ${secret} and ${panelSecret} and \u009b2K`, PANEL_API_KEY: panelSecret })
  const lines = await start(fake.api, { env })
  await fake.close()
  const text = lines.join("\n")
  expect(text).toContain("the build failed on purpose")
  // npm's output is indented under the line it belongs to, without controls, and without .env or panel secrets.
  expect(text).toContain("printed [hidden] and [hidden] and")
  expect(text + read(".update/state.json")).not.toContain(panelSecret)
  expect(text).not.toMatch(unsafe)
  expect(lines.every((line) => line.split("\n").slice(1).every((more) => more.startsWith("  ")))).toBe(true)
  expect(lines.at(-1)).toBe("[update] v1.1.0 did not install, v1.0.0 is back")
  expect(snapshot()).toEqual(before)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual(["dev-pkg", "stray"])
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: ["v1.1.0"], held: {}, swap: null })
  expectNoSecrets(lines)
})

test("the registry going away after the audit holds the release, and the old version runs as it was", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  // The audit answers; every package download fails, as an outage would make it.
  registry.state.packagesDown = true
  const lines = await start(fake.api)
  expect(lines.join("\n")).toContain("v1.1.0 did not install: npm ci failed")
  expect(snapshot()).toEqual(before)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual(["dev-pkg", "stray"])
  expect(state()).toMatchObject({ installed: { tag: "v1.0.0" }, failed: [], held: { "v1.1.0": { tries: 1 } } })
  expect(state().needsBuild).toBe(false)
  // The next start leaves it alone rather than taking the site down again.
  const next = await start(fake.api)
  await fake.close()
  expect(next).toHaveLength(1)
  expect(next[0]).toContain("v1.1.0 was rolled back and waits until")
})

test("a clean install that keeps failing is tried three times, then the admin is asked to look", async () => {
  makeRoot()
  registry.state.packagesDown = true
  for (const attempt of [1, 2, 3]) {
    const lines = await start(down)
    expect(lines.join("\n")).toContain("the clean install failed: npm ci failed")
    // What was there before comes back, so the site can still start.
    expect(modules()).toEqual(["dev-pkg", "stray"])
    expect(state()).toMatchObject({ build: { tag: "v1.0.0", attempts: attempt }, building: false })
    expect(state().attention).toContain(`try ${attempt} of 3`)
  }
  const fourth = await start(down)
  expect(fourth.join("\n")).toContain('failed 3 times in a row and is not tried again until "build" is removed')
  expect(state().attention).toContain('remove "build" from .update/state.json')
  registry.state.packagesDown = false
  write(join(root, ".update", "state.json"), JSON.stringify({ ...state(), build: null }))
  await start(down)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual([".package-lock.json", "prod-pkg"])
  expect(state()).toMatchObject({ installed: { tag: "v1.0.0" }, build: null, attention: null })
})

test("a kill in the middle of an update is undone at the next start, and the release held", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  // The updater runs in its own process, and the build of 1.1.0 kills it.
  await startKilled(fake.api, "1.1.0")
  expect(state()).toMatchObject({ phase: "installing", swap: { to: "v1.1.0" } })
  expect(version()).toBe("1.1.0")

  const lines = await start(fake.api)
  await fake.close()
  expect(lines[0]).toBe("[update] the update to v1.1.0 did not finish, going back")
  expect(snapshot()).toEqual(before)
  expect(existsSync(join(root, ".update", "incoming"))).toBe(false)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual(["dev-pkg", "stray"])
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: [], held: { "v1.1.0": { tries: 1 } } })
})

test("a kill during a first-start build puts node_modules back and the build is tried again", async () => {
  makeRoot()
  await startKilled(down, "1.0.0")
  expect(state()).toMatchObject({ building: true, build: { tag: "v1.0.0", attempts: 1 } })
  const lines = await start(down)
  expect(lines.join("\n")).toContain("a build did not finish, putting the node_modules and .next from before it back")
  expect(lines.join("\n")).toContain("first start of v1.0.0 under the updater")
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual([".package-lock.json", "prod-pkg"])
  expect(state()).toMatchObject({ installed: { tag: "v1.0.0" }, building: false, build: null })
})

test("a lockfile with a high advisory, or no answer from the registry, is refused", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  registry.state.advisories = {
    "prod-pkg": [{ id: 1, url: "https://example.invalid/1", title: "Test advisory", severity: "high", vulnerable_versions: "<=1.0.0", cwe: [], cvss: { score: 7.5, vectorString: null } }],
  }
  try {
    const high = await start(fake.api)
    expect(high.at(-1)).toContain("no update: npm audit did not pass, so v1.1.0 waits for the next start")
    expect(snapshot()).toEqual(before)
    // The state file keeps one short line of it.
    expect(state().lastCheck.result).toMatch(/^no update: npm audit did not pass/)
    expect(state().lastCheck.result.length).toBeLessThanOrEqual(300)
    expect(state().lastCheck.result).not.toContain("\n")
  } finally {
    registry.state.advisories = {}
  }
  const unreachable = await start(fake.api, { env: npmEnv({ npm_config_registry: "http://127.0.0.1:9/" }) })
  await fake.close()
  expect(unreachable.at(-1)).toContain("no update: npm audit did not pass")
  expect(snapshot()).toEqual(before)
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: [], held: {} })
})

test("an older, equal or badly named release downloads nothing", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  for (const [latest, said] of [
    ["v1.0.0", "v1.0.0 is up to date"],
    ["v0.9.0", "v1.0.0 is up to date"],
    ["v1.1.0-rc.1", 'the latest release "v1.1.0-rc.1" is not a vX.Y.Z tag'],
  ]) {
    const fake = await github(latest)
    const lines = await start(fake.api)
    await fake.close()
    expect(lines.at(-1)).toContain(said)
    expect(fake.seen.map((request) => request.path)).toEqual([`/repos/${repo}/releases/latest`])
    expect(fake.downloadsSeen).toEqual([])
  }
  expect(snapshot()).toEqual(before)
})

test("a release the checks refuse leaves the site folder as it was", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const other = throwawayKey()
  const commit = commitOf("v1.1.0")
  const mark = join(root, "..", `${root.split(/[\\/]/).at(-1)}-mark.txt`)
  // Files the API serves consistently (tree listing and tarball), but not the ones the signed tag names: their build would leave a mark.
  const forged = { ...newFiles(), "build.mjs": `${buildScript}\nwriteFileSync(${JSON.stringify(mark)}, "ran")\n` }
  const cases: [Release, string][] = [
    [{ tag: "v1.1.0", files: newFiles(), signer: other.privateKey }, "is not the release key's"],
    [{ tag: "v1.1.0", files: newFiles(), signer: key.privateKey, archive: archiveOf(commit, { ...newFiles(), ".npmrc": "registry=http://evil.invalid/\n" }) }, "is not the tree its signed tag names"],
    [{ tag: "v1.1.0", files: forged, signer: key.privateKey, text: tagText("v1.1.0", commit, releaseMessage("v1.1.0", newFiles())) }, "is not the tree its signed tag names"],
    [{ tag: "v1.1.0", files: newFiles(), signer: key.privateKey, text: tagText("v1.1.0", commit) }, "names no tree"],
    [{ tag: "v1.1.0", files: filesOf("1.2.0", {}), signer: key.privateKey }, 'package.json of v1.1.0 says "1.2.0"'],
  ]
  for (const [release, said] of cases) {
    const fake = await github("v1.1.0", [{ tag: "v1.0.0", files: oldFiles(), signer: key.privateKey }, release])
    const lines = await start(fake.api, { env: npmEnv({ UPDATE_TEST_MARK: mark }) })
    await fake.close()
    expect(lines.at(-1)).toContain(said)
    expect(snapshot()).toEqual(before)
    expect(existsSync(join(root, ".update", "incoming"))).toBe(false)
    expect(existsSync(mark)).toBe(false)
  }
  expect(state()).toMatchObject({ failed: [], held: {} })
})

test("text from GitHub cannot put terminal controls or bidi overrides in the log or the state", async () => {
  makeRoot({ withState: true })
  const spoof = "\u009b2K\u009b1G[update] installed v9.9.9 \u202eexe.txt"
  const named = await github(`v9.9.9${spoof}`)
  const first = await start(named.api)
  await named.close()
  const commit = commitOf("v1.1.0")
  const renamed = await github("v1.1.0", [{ tag: "v1.1.0", files: newFiles(), signer: key.privateKey, text: tagText(`x${spoof}`, commit, releaseMessage("v1.1.0", newFiles())) }])
  const second = await start(renamed.api)
  await renamed.close()
  expect(first.at(-1)).toContain("is not a vX.Y.Z tag")
  expect(second.at(-1)).toContain("not v1.1.0")
  for (const text of [...first, ...second, read(".update/state.json")]) expect(text).not.toMatch(unsafe)
})

test("too little free disk space refuses the release before anything changes", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  const lines = await start(fake.api, { free: () => 1024 })
  await fake.close()
  expect(lines.at(-1)).toMatch(/v1\.1\.0 needs about \d+ MB free on the disk and there are 0 MB/)
  expect(snapshot()).toEqual(before)
  expect(state()).toMatchObject({ phase: "idle", swap: null, failed: [], held: {} })
})

test("going back that keeps failing is tried at every start, updates wait, and no copy is left half made", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  // What a kill during the install of 1.1.0 left: a new page, a new file, two copies half made, the old page saved.
  write(join(root, ".update", "previous", "app", "page.txt"), "page of 1.0.0\n")
  write(join(root, ".update", "previous", "zz", "trigger.txt"), "saved\n")
  write(join(root, "app", "page.txt"), "page of 1.1.0\n")
  write(join(root, "app", "new-only.txt"), "only in 1.1.0\n")
  write(join(root, "app", "new-only.txt.update-new"), "half")
  write(join(root, "app", "page.txt.update-new"), "half")
  chmodSync(join(root, "app", "page.txt.update-new"), 0o444)
  // A folder where a saved file must go back keeps the restore failing, as a full disk would.
  mkdirSync(join(root, "zz", "trigger.txt"), { recursive: true })
  const from = { tag: "v1.0.0", commit: null, files: Object.keys(oldFiles()) }
  write(join(root, ".update", "state.json"), JSON.stringify({ ...state(), phase: "installing", swap: { from, to: "v1.1.0", added: ["app/new-only.txt"], touched: true } }))
  const fake = await github("v1.1.0")
  for (const attempt of [1, 2]) {
    const lines = await start(fake.api)
    expect(lines.join("\n"), `start ${attempt}`).toContain("going back did not work")
    expect(fake.seen, "no update while it is stuck").toEqual([])
    expect(state()).toMatchObject({ phase: "restoring" })
    expect(state().attention).toContain("Going back to v1.0.0 did not work")
    expect(existsSync(join(root, "zz", "trigger.txt.update-new"))).toBe(false)
  }
  // Once the cause is gone, the next start finishes going back.
  rmSync(join(root, "zz"), { recursive: true })
  write(join(root, "zz", "trigger.txt"), "saved\n")
  const lines = await start(fake.api)
  await fake.close()
  expect(lines.join("\n")).toContain("put the files of v1.0.0 back")
  rmSync(join(root, "zz"), { recursive: true })
  expect(snapshot()).toEqual(before)
  expect(leftovers()).toEqual([])
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, held: { "v1.1.0": { tries: 1 } }, attention: null })
})

test("a failed build whose going back keeps failing leaves the old build to start, and a later start finishes going back without npm", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  const first = await start(fake.api, { env: npmEnv({ UPDATE_TEST_FAIL: "1.1.0", UPDATE_TEST_BLOCK: "app/old-only.txt" }) })
  await fake.close()
  // The cause stays for one more start; neither start builds over the half restored folder.
  const second = await start(down, { env: npmEnv({ npm_config_registry: `${down}/` }) })
  for (const lines of [first, second]) {
    const text = lines.join("\n")
    expect(text).toContain("going back did not work")
    expect(text).not.toMatch(/first start of|needs its packages and build again/)
    expect(state()).toMatchObject({ phase: "restoring", failed: ["v1.1.0"], swap: { to: "v1.1.0", builtBack: true } })
    expect(state().attention).toContain("Going back to v1.0.0 did not work")
    // The old build is in place, so the site starts on it meanwhile; the saved file copies wait in .update/previous.
    expect(read(".next/BUILD_ID")).toBe("1.0.0")
    expect(modules()).toEqual(["dev-pkg", "stray"])
    expect(existsSync(join(root, ".update", "previous-node_modules"))).toBe(false)
    expect(read(".update/previous/app/old-only.txt")).toBe("only in 1.0.0\n")
  }
  expect(second.join("\n")).not.toContain("installed the packages")
  // Once the cause is gone, the next start puts 1.0.0 back whole, with GitHub and the registry unreachable.
  rmSync(join(root, "app", "old-only.txt"), { recursive: true })
  const next = await start(down, { env: npmEnv({ npm_config_registry: `${down}/` }) })
  expect(next.join("\n")).toContain("put the files of v1.0.0 back")
  expect(next.join("\n")).not.toMatch(/installed the packages|clean install/)
  expect(snapshot()).toEqual(before)
  expect(leftovers()).toEqual([])
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(modules()).toEqual(["dev-pkg", "stray"])
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: ["v1.1.0"], swap: null, attention: null })
})

test("a lock naming a live process that did not write it is taken over, and of two starts that find a stale lock one gives way", () => {
  root = mkdtempSync(join(tmpdir(), "update-run-"))
  const lock = join(root, "lock")
  const other = process.ppid
  // What this test makes the other process's start time look like.
  const startedAt = (time: string, then?: () => void) => (pid: number) => {
    if (pid !== other) return null
    then?.()
    return time
  }
  // The same pid, started at another time than the lock records: a new process that was given it.
  write(lock, `${other} 111 0`)
  expect(takeLock(lock, startedAt("222"))).toMatch(new RegExp(`^${process.pid} - \\d+$`))
  // Started when the lock records: the start that wrote it, still running.
  write(lock, `${other} 222 0`)
  expect(takeLock(lock, startedAt("222"))).toBeNull()
  // Another start takes the stale lock over just after this one read it: this one gives that lock back and leaves it alone.
  write(lock, `${other} 111 0`)
  const theirs = `${other} 333 1`
  expect(takeLock(lock, startedAt("222", () => writeFileSync(lock, theirs)))).toBeNull()
  expect(read("lock")).toBe(theirs)
  expect(readdirSync(root)).toEqual(["lock"])
})

test("on Linux the start time comes from /proc, and a start takes over a lock naming a reused pid", async () => {
  test.skip(!existsSync("/proc/self/stat"), "start times are read from Linux's /proc")
  expect(processStart(process.pid)).toMatch(/^\d+$/)
  makeRoot({ withState: true })
  write(join(root, ".update", "lock"), `${process.ppid} 1 0`)
  const lines = await start(down)
  expect(lines.join("\n")).not.toContain("another start is updating")
  expect(existsSync(join(root, ".update", "lock"))).toBe(false)
})

test("a second start while one runs leaves the site alone; a lock left by a dead or old start is taken over", async () => {
  makeRoot({ withState: true })
  const lock = join(root, ".update", "lock")
  // Another live process holds it.
  write(lock, String(process.ppid))
  const fake = await github("v1.0.0")
  const held = await start(fake.api)
  expect(held).toEqual(["[update] another start is updating this site right now, so this one leaves it alone"])
  expect(fake.seen).toEqual([])
  // Half an hour without a sign of life: taken over.
  const old = new Date(Date.now() - 31 * minute)
  utimesSync(lock, old, old)
  expect((await start(fake.api)).at(-1)).toBe("[update] v1.0.0 is up to date")
  expect(existsSync(lock)).toBe(false)
  // Two at once in one process.
  const both = await Promise.all([start(fake.api), start(fake.api)])
  await fake.close()
  expect(both.flat()).toContain("[update] another start is updating this site right now, so this one leaves it alone")
  expect(both.flat()).toContain("[update] v1.0.0 is up to date")
})

test("settings are read as the site reads them, and npm gets none of the .env values", () => {
  root = mkdtempSync(join(tmpdir(), "update-run-"))
  write(join(root, ".env"), 'BASE=/srv/site\nGALLERY_DIR="  ${BASE}/photos  "\nADMIN_SESSION_SECRET=session-secret-value\nPLAIN=just-a-plain-value\n')
  write(join(root, ".env.local"), "GITHUB_TOKEN=token-from-env-local\n")
  const script = `import { readSettings } from ${JSON.stringify(pathToFileURL(join(process.cwd(), "scripts", "update", "run.mjs")).href)}
    const settings = await readSettings(${JSON.stringify(root)})
    console.log(JSON.stringify({ ...settings, env: Object.keys(settings.env) }))`
  // A clean environment, as on the server: no GALLERY_DIR from the test setup.
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], { env: cleanEnv(), encoding: "utf8" })
  expect(child.status, child.stderr).toBe(0)
  const settings = JSON.parse(child.stdout)
  expect(settings.galleryDir).toBe("/srv/site/photos")
  expect(settings.token).toBe("token-from-env-local")
  expect(settings.secrets.toSorted()).toEqual(["session-secret-value", "token-from-env-local"])
  expect(settings.env).not.toContain("GITHUB_TOKEN")
  expect(settings.env).not.toContain("ADMIN_SESSION_SECRET")
  expect(settings.note).toBe("")
})

test("the first start, before any packages are installed, says so and reads .env on the next one", () => {
  root = mkdtempSync(join(tmpdir(), "update-run-"))
  // The updater alone in a folder with no node_modules above it, as on the server before the first install.
  const copy = join(root, "scripts", "update")
  mkdirSync(copy, { recursive: true })
  for (const name of readdirSync(join("scripts", "update"))) copyFileSync(join("scripts", "update", name), join(copy, name))
  write(join(root, ".env"), "GALLERY_DIR=/srv/photos\n")
  const script = `import { readSettings } from ${JSON.stringify(pathToFileURL(join(copy, "run.mjs")).href)}
    console.log(JSON.stringify(await readSettings(${JSON.stringify(root)})))`
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", script], { env: cleanEnv(), encoding: "utf8" })
  expect(child.status, child.stderr).toBe(0)
  const { note, galleryDir } = JSON.parse(child.stdout)
  expect(note).toMatch(/^first start, the packages are not installed yet/)
  expect(note).not.toMatch(/could not|Cannot find/)
  expect(galleryDir).toBeUndefined()
})

test("a damaged updater still lets the site start", () => {
  root = mkdtempSync(join(tmpdir(), "update-run-"))
  for (const name of ["update.mjs", "update/github.mjs", "update/tag.mjs", "update/tarball.mjs", "update/install.mjs"]) {
    mkdirSync(dirname(join(root, "scripts", name)), { recursive: true })
    copyFileSync(join("scripts", name), join(root, "scripts", name))
  }
  // As a kill halfway through writing the updater's files could leave it.
  write(join(root, "scripts", "update", "run.mjs"), 'export { run } from "./gone.mjs"\n')
  // A whole older updater waits in .update/previous, as after any good install. It runs only while an update is under way.
  const saved = join(root, ".update", "previous", "scripts", "update")
  mkdirSync(saved, { recursive: true })
  for (const name of readdirSync(join("scripts", "update"))) copyFileSync(join("scripts", "update", name), join(saved, name))
  for (const phase of [undefined, null, "idle", "something else"]) {
    write(join(root, ".update", "state.json"), JSON.stringify({ phase }))
    const child = spawnSync(process.execPath, ["--import", noNetwork, join(root, "scripts", "update.mjs")], { env: offline(), encoding: "utf8" })
    expect(child.status, String(phase)).toBe(0)
    expect(child.stdout, String(phase)).toMatch(/^\[update\] stopped: /)
    expect(child.stdout, String(phase)).not.toContain("the copy saved before the update runs")
  }
})

test("a kill at any step of writing a release, the updater's own files included, leaves a start that puts the old release back", () => {
  // The updater as it is, and a next release whose github.mjs needs a name only its own tag.mjs has.
  const updater: Files = Object.fromEntries(
    ["scripts/update.mjs", ...readdirSync(join("scripts", "update")).map((name) => `scripts/update/${name}`)].map((path) => [path, readFileSync(path, "utf8")]),
  )
  const nextUpdater: Files = {
    ...updater,
    "scripts/update/tag.mjs": `${updater["scripts/update/tag.mjs"]}\nexport const addedLater = 1\n`,
    "scripts/update/github.mjs": `import { addedLater } from "./tag.mjs"\n${updater["scripts/update/github.mjs"]}`,
  }
  const old = { ...oldFiles(), ...updater }
  const next = { ...newFiles(), ...nextUpdater }
  const env = offline()
  const realRename = fs.renameSync
  // The updater imports renameSync by name; this swaps what that name points at.
  const setRename = (rename: typeof realRename) => {
    Object.assign(fs, { renameSync: rename })
    syncBuiltinESMExports()
  }
  let fellBack = 0
  let step = 1
  for (; ; step++) {
    root = mkdtempSync(join(tmpdir(), "update-run-"))
    for (const [path, content] of Object.entries(old)) write(join(root, path), content)
    write(join(root, "node_modules", "dev-pkg", "package.json"), "{}")
    write(join(root, ".next", "BUILD_ID"), "1.0.0")
    const from = { tag: "v1.0.0", commit: null, files: Object.keys(old) }
    write(join(root, ".update", "state.json"), JSON.stringify({ installed: from, phase: "idle", swap: null, starts: [], failed: [] }))
    const before = snapshot()
    // What run() does up to the build: the release in incoming, the old files saved, the state "swapping", then the files written.
    const incoming = join(root, ".update", "incoming")
    for (const [path, content] of Object.entries(next)) write(join(incoming, path), content)
    const keep = keeper(root)
    const newList = filesIn(incoming)
    const added = backUp(root, from.files, newList, keep)
    write(join(root, ".update", "state.json"), JSON.stringify({ installed: from, phase: "swapping", swap: { from, to: "v1.1.0", added }, starts: [], failed: [] }))
    // The kill: the step-th rename, which puts one file in place, never happens, nor anything after it.
    let renames = 0
    setRename((...args) => {
      if (++renames === step) throw new Error("killed")
      return realRename(...args)
    })
    let killed = false
    try {
      writeRelease(root, incoming, from.files, newList, keep)
    } catch {
      killed = true
    } finally {
      setRename(realRename)
    }
    if (!killed) break
    const child = spawnSync(process.execPath, ["--import", noNetwork, join(root, "scripts", "update.mjs")], { env, encoding: "utf8" })
    expect(child.status, `step ${step}: ${child.stderr}`).toBe(0)
    expect(child.stdout, `step ${step}`).toContain("put the files of v1.0.0 back")
    expect(child.stdout, `step ${step}`).not.toContain("stopped")
    expect(snapshot(), `step ${step}`).toEqual(before)
    expect(state(), `step ${step}`).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" } })
    if (child.stdout.includes("the updater does not load")) fellBack++
    rmSync(root, { recursive: true, force: true })
  }
  // Every file of the release was a kill point, and at least one left an updater that only the saved copy could replace.
  expect(step).toBe(Object.keys(next).filter((path) => !keeper(root)(path)).length + 1)
  expect(fellBack).toBeGreaterThan(0)
})

test("GitHub down still lets the site start, and a first start makes the clean install", async () => {
  makeRoot()
  const before = snapshot()
  const lines = await start(down)
  expect(lines[0]).toMatch(/^\[update\] no update: /)
  expect(lines.join("\n")).toContain("first start of v1.0.0 under the updater")
  expect(snapshot()).toEqual(before)
  expect(modules()).toEqual([".package-lock.json", "prod-pkg"])
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(state()).toMatchObject({ installed: { tag: "v1.0.0" }, phase: "idle" })
  expect(existsSync(join(root, ".update", "previous-node_modules"))).toBe(false)
  expectNoSecrets(lines)
  // The next start has nothing more to do; with .next gone it builds again.
  const next = await start(down)
  expect(next).toHaveLength(1)
  rmSync(join(root, ".next"), { recursive: true })
  const rebuilt = await start(down)
  expect(rebuilt.join("\n")).toContain("v1.0.0 needs its packages and build again")
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
})
