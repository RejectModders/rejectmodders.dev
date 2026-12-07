// The whole start: a site folder at v1.0.0, GitHub with a signed v1.1.0, and
// a registry, all on this machine. npm ci, npm audit and the build really run.
import { expect, test } from "@playwright/test"
import { spawn } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { run } from "../../../scripts/update/run.mjs"
import { archiveOf, commitOf, fakeGitHub, fakeRegistry, throwawayKey, type Files, type Release } from "./helpers"

// On a busy Windows machine a connection to 127.0.0.1 now and then times out
// (ETIMEDOUT), which the updater rightly takes as "no update". Those runs go again.
test.describe.configure({ mode: "serial", retries: 2 })
test.setTimeout(300_000)

const repo = "RejectModders/rejectmodders.dev"
const token = "test-token-value-0123456789"
const secret = "env-value-that-must-never-be-logged"
const key = throwawayKey()
const minute = 60_000
let registry: Awaited<ReturnType<typeof fakeRegistry>>
let root = ""

test.beforeAll(async () => {
  registry = await fakeRegistry()
})
test.afterAll(() => registry.close())
test.afterEach(() => rmSync(root, { recursive: true, force: true }))

// Fails or kills the updater on purpose when the test says so, then leaves a build marker.
const buildScript = `import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
const { version } = JSON.parse(readFileSync("package.json", "utf8"))
if (version === process.env.UPDATE_TEST_KILL) {
  process.kill(Number(process.env.UPDATE_TEST_PID), "SIGKILL")
  process.exit(1)
}
if (version === process.env.UPDATE_TEST_FAIL) {
  console.error("the build failed on purpose")
  process.exit(1)
}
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

/** A site folder at v1.0.0, with what lives beside a release: settings, photos, a stray install. */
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
const npmEnv = (extra: Record<string, string> = {}) => ({
  ...process.env,
  npm_config_registry: `${registry.at}/`,
  npm_config_userconfig: join(root, "empty.npmrc"),
  npm_config_fetch_retries: "0",
  ...extra,
})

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

async function start(api: string, { env = npmEnv(), now = Date.now() } = {}) {
  const lines: string[] = []
  await run({ root, api, repo, token, key: key.publicKey, env, now: () => now, log: (line) => void lines.push(line) })
  return lines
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
  expect(JSON.parse(read("package.json")).version).toBe("1.1.0")
  expect(read("app/page.txt")).toBe("page of 1.1.0\n")
  expect(read("lib/deep/new.txt")).toBe("new folder\n")
  expect(existsSync(join(root, "app/old-only.txt"))).toBe(false)
  expect(read(".next/BUILD_ID")).toBe("1.1.0")
  // Production packages only, from the lockfile, and nothing a stray install left.
  expect(readdirSync(join(root, "node_modules")).toSorted()).toEqual([".package-lock.json", "prod-pkg"])
  expect(strayModules()).toEqual([])
  expect(existsSync(join(root, ".update", "incoming"))).toBe(false)
  expect(existsSync(join(root, ".update", "npm-cache"))).toBe(false)
  // Never touched.
  expect(read(".env")).toBe(`GITHUB_TOKEN=${token}\nSECRET=${secret}\n`)
  expect(read(".env.example")).toBe("LOCAL=changed by the owner\n")
  expect(read("gallery/photo.jpg")).toBe("photo")
  expect(read("notes.txt")).toBe("in neither release")
  // The old files are kept for a rollback.
  expect(read(".update/previous/app/old-only.txt")).toBe("only in 1.0.0\n")
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.1.0", commit: commitOf("v1.1.0") }, failed: [] })
  expect(fake.downloadsSeen.map((request) => request.authorization)).toEqual([undefined])
  expectNoSecrets(lines)
})

test("three starts within 15 minutes of an install put the old version back", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  const t0 = Date.now()
  await start(fake.api, { now: t0 })
  expect(JSON.parse(read("package.json")).version).toBe("1.1.0")
  await start(fake.api, { now: t0 + minute })
  expect(JSON.parse(read("package.json")).version).toBe("1.1.0")
  const lines = await start(fake.api, { now: t0 + 2 * minute })
  expect(lines.join("\n")).toContain("v1.1.0 started 3 times within 15 minutes of its install, going back")
  expect(snapshot()).toEqual(before)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: ["v1.1.0"] })
  const again = await start(fake.api, { now: t0 + 3 * minute })
  expect(again.join("\n")).toContain("v1.1.0 failed before and is skipped")
  await fake.close()
})

test("restarts after the 15 minutes leave the new version alone", async () => {
  makeRoot({ withState: true })
  const fake = await github("v1.1.0")
  const t0 = Date.now()
  await start(fake.api, { now: t0 })
  await start(fake.api, { now: t0 + 16 * minute })
  await start(fake.api, { now: t0 + 17 * minute })
  await fake.close()
  expect(JSON.parse(read("package.json")).version).toBe("1.1.0")
  expect(state().failed).toEqual([])
})

test("a failed build puts the old version back and marks the tag failed", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  const lines = await start(fake.api, { env: npmEnv({ UPDATE_TEST_FAIL: "1.1.0" }) })
  await fake.close()
  expect(lines.join("\n")).toContain("the build failed on purpose")
  expect(lines.at(-1)).toBe("[update] v1.1.0 failed, v1.0.0 is back")
  expect(snapshot()).toEqual(before)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(readdirSync(join(root, "node_modules")).toSorted()).toEqual([".package-lock.json", "prod-pkg"])
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: ["v1.1.0"], swap: null })
  expectNoSecrets(lines)
})

test("a kill in the middle of an update is undone at the next start", async () => {
  makeRoot({ withState: true })
  const before = snapshot()
  const fake = await github("v1.1.0")
  // The updater runs in its own process, and the build of 1.1.0 kills it.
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
        UPDATE_TEST_OPTIONS: JSON.stringify({ root, api: fake.api, repo, token, key: key.publicKey.export({ type: "spki", format: "pem" }), env: npmEnv({ UPDATE_TEST_KILL: "1.1.0" }) }),
      },
      stdio: "ignore",
    },
  )
  const exit = await new Promise<{ code: number | null; signal: string | null }>((done) => child.on("close", (code, signal) => done({ code, signal })))
  expect(exit.code === 0 && exit.signal === null).toBe(false)
  expect(state()).toMatchObject({ phase: "installing", swap: { to: "v1.1.0" } })
  expect(JSON.parse(read("package.json")).version).toBe("1.1.0")

  const lines = await start(fake.api)
  await fake.close()
  expect(lines[0]).toBe("[update] the update to v1.1.0 did not finish, going back")
  expect(snapshot()).toEqual(before)
  expect(existsSync(join(root, ".update", "incoming"))).toBe(false)
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: ["v1.1.0"] })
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
  } finally {
    registry.state.advisories = {}
  }
  const unreachable = await start(fake.api, { env: npmEnv({ npm_config_registry: "http://127.0.0.1:9/" }) })
  await fake.close()
  expect(unreachable.at(-1)).toContain("no update: npm audit did not pass")
  expect(snapshot()).toEqual(before)
  expect(state()).toMatchObject({ phase: "idle", installed: { tag: "v1.0.0" }, failed: [] })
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
  const cases: [Release, string][] = [
    [{ tag: "v1.1.0", files: newFiles(), signer: other.privateKey }, "is not the release key's"],
    [{ tag: "v1.1.0", files: newFiles(), signer: key.privateKey, archive: archiveOf(commit, { ...newFiles(), ".npmrc": "registry=http://evil.invalid/\n" }) }, ".npmrc is not in the commit"],
    [{ tag: "v1.1.0", files: filesOf("1.2.0", {}), signer: key.privateKey }, 'package.json of v1.1.0 says "1.2.0"'],
  ]
  for (const [release, said] of cases) {
    const fake = await github("v1.1.0", [release])
    const lines = await start(fake.api)
    await fake.close()
    expect(lines.at(-1)).toContain(said)
    expect(snapshot()).toEqual(before)
    expect(existsSync(join(root, ".update", "incoming"))).toBe(false)
  }
  expect(state().failed).toEqual([])
})

test("GitHub down still lets the site start, and a first start makes the clean install", async () => {
  makeRoot()
  const before = snapshot()
  const lines = await start("http://127.0.0.1:9")
  expect(lines[0]).toMatch(/^\[update\] no update: /)
  expect(lines.join("\n")).toContain("first start of v1.0.0 under the updater")
  expect(snapshot()).toEqual(before)
  expect(readdirSync(join(root, "node_modules")).toSorted()).toEqual([".package-lock.json", "prod-pkg"])
  expect(read(".next/BUILD_ID")).toBe("1.0.0")
  expect(state()).toMatchObject({ installed: { tag: "v1.0.0" }, phase: "idle" })
  expectNoSecrets(lines)
  // The next start has nothing more to do.
  const next = await start("http://127.0.0.1:9")
  expect(next).toHaveLength(1)
})
