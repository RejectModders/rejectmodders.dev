import { expect, test } from "@playwright/test"
import { execFileSync } from "node:child_process"
import { createPublicKey } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { Readable } from "node:stream"
import { gitHub, treeOfFolder } from "../../../scripts/update/github.mjs"
import { readReleaseKey, treeId } from "../../../scripts/update/tag.mjs"
import { unpackTarball } from "../../../scripts/update/tarball.mjs"
import { archiveOf, commitOf, fakeGitHub, mainHead, throwawayKey, treeOf, type Release } from "./helpers"

const repo = "owner/site"
const key = throwawayKey()
const releaseKey = readReleaseKey("scripts/update/release-key.pem")
const files = { "package.json": '{"version":"3.0.0"}\n', "app/page.tsx": "export default 1\n" }
const release: Release = { tag: "v3.0.0", files, signer: key.privateKey }
const commit = commitOf("v3.0.0")
const tree = treeId(treeOf(files))
// A tag made by git tag -s with a tree line, its throwaway key and git archive of it.
const made = JSON.parse(readFileSync("tests/unit/update/fixtures/v1.2.3-tree-tag.json", "utf8"))

// A connection to 127.0.0.1 can time out on a busy Windows machine; see run.spec.ts.
test.describe.configure({ retries: 2 })

let fake: Awaited<ReturnType<typeof fakeGitHub>>
let dir = ""
test.beforeEach(async () => {
  fake = await fakeGitHub(repo, [release], "v3.0.0")
  dir = mkdtempSync(join(tmpdir(), "update-github-"))
})
test.afterEach(async () => {
  await fake.close()
  rmSync(dir, { recursive: true, force: true })
})

const client = () => gitHub({ api: fake.api, repo, key: key.publicKey })

test("the real v2.1.1 tag's signature holds as GitHub serves it, but it names no tree, so it is refused", async () => {
  const real = JSON.parse(readFileSync("tests/unit/update/fixtures/v2.1.1-tag.json", "utf8"))
  fake.answer("/git/ref/tags/v2.1.1", { status: 200, body: real.ref })
  fake.answer(`/git/tags/${real.ref.object.sha}`, { status: 200, body: real.tag })
  await expect(gitHub({ api: fake.api, repo, key: releaseKey }).signedTag("v2.1.1")).rejects.toThrow("The signed text of v2.1.1 names no tree")
})

test("a tag made by git tag -s with a tree line passes, and git archive of it is that tree, executable bit and all", async () => {
  fake.answer("/git/ref/tags/v1.2.3", { status: 200, body: made.ref })
  fake.answer(`/git/tags/${made.ref.object.sha}`, { status: 200, body: made.tag })
  expect(await gitHub({ api: fake.api, repo, key: createPublicKey(made.key) }).signedTag("v1.2.3")).toEqual({ commit: made.commit, tree: made.tree })
  // Unpacked as the updater does: scripts/run.sh comes back executable.
  const dest = join(dir, "made")
  mkdirSync(dest)
  const executable = await unpackTarball(Readable.from([Buffer.from(made.archive, "base64")]), dest)
  expect([...executable].filter(([, runs]) => runs)).toEqual([["scripts/run.sh", true]])
  expect(treeOfFolder(dest, executable)).toBe(made.tree)
  // The same files without the executable bit are another tree.
  expect(treeOfFolder(dest, new Map())).not.toBe(made.tree)
})

test("the git tree worked out from files is git's own, for this whole repository", () => {
  // git archive turns line ends into CRLF on Windows unless told not to; GitHub's archive never does.
  const archive = execFileSync("git", ["-c", "core.autocrlf=false", "archive", "--format=tar.gz", "--prefix=site/", "HEAD"], { maxBuffer: 256 * 1024 * 1024 })
  const want = execFileSync("git", ["rev-parse", "HEAD^{tree}"], { encoding: "utf8" }).trim()
  return unpackTarball(Readable.from([archive]), dir).then((executable) => expect(treeOfFolder(dir, executable)).toBe(want))
})

test("a signed tag on main is followed to its commit and tree, asked for by exact refs", async () => {
  const gh = client()
  expect(await gh.latest()).toBe("v3.0.0")
  expect(await gh.signedTag("v3.0.0")).toEqual({ commit, tree })
  await gh.onMain("v3.0.0", commit)
  const paths = fake.seen.map((request) => request.path)
  expect(paths).toContain(`/repos/${repo}/git/ref/tags/v3.0.0`)
  expect(paths).toContain(`/repos/${repo}/git/ref/tags/main`)
  expect(paths).toContain(`/repos/${repo}/compare/${mainHead}...${commit}`)
})

test("the release key decides, whatever GitHub says", async () => {
  await expect(gitHub({ api: fake.api, repo, key: releaseKey }).signedTag("v3.0.0")).rejects.toThrow("is not the release key's")
})

test("a lightweight tag, an unverified one or another ref is refused", async () => {
  fake.answer("/git/ref/tags/v3.0.0", { status: 200, body: { ref: "refs/tags/v3.0.0", object: { type: "commit", sha: commit } } })
  await expect(client().signedTag("v3.0.0")).rejects.toThrow("is not an annotated tag")
  fake.answer("/git/ref/tags/v3.0.0", { status: 200, body: { ref: "refs/heads/v3.0.0", object: { type: "tag", sha: commit } } })
  await expect(client().signedTag("v3.0.0")).rejects.toThrow("another ref")
  fake.answer("/git/ref/tags/v3.0.0", { status: 404, body: {} })
  await expect(client().signedTag("v3.0.0")).rejects.toThrow("GitHub answered 404")
})

test("GitHub's verified flag must hold too", async () => {
  const fresh = await fakeGitHub(repo, [release], "v3.0.0")
  const ref = await (await fetch(`${fresh.api}/repos/${repo}/git/ref/tags/v3.0.0`)).json()
  const object = await (await fetch(`${fresh.api}/repos/${repo}/git/tags/${ref.object.sha}`)).json()
  fresh.answer(`/git/tags/${ref.object.sha}`, { status: 200, body: { ...object, verification: { ...object.verification, verified: false, reason: "unknown_key" } } })
  await expect(gitHub({ api: fresh.api, repo, key: key.publicKey }).signedTag("v3.0.0")).rejects.toThrow("does not call the signature of v3.0.0 verified (unknown_key)")
  await fresh.close()
})

test("a commit off main is refused", async () => {
  for (const status of ["ahead", "diverged"]) {
    fake.answer(`/compare/${mainHead}...${commit}`, { status: 200, body: { status } })
    await expect(client().onMain("v3.0.0", commit)).rejects.toThrow("is not on main")
  }
  fake.answer(`/compare/${mainHead}...${commit}`, { status: 500, body: {} })
  await expect(client().onMain("v3.0.0", commit)).rejects.toThrow("GitHub answered 500")
})

test("a tag named main refuses the release, since it could shadow the branch", async () => {
  fake.answer("/git/ref/tags/main", { status: 200, body: { ref: "refs/tags/main", object: { type: "commit", sha: commit } } })
  await expect(client().onMain("v3.0.0", commit)).rejects.toThrow("A tag is named main")
})

test("a download that is not the signed tree is refused", async () => {
  const cases: Buffer[] = [
    archiveOf(commit, { ...files, ".npmrc": "registry=http://evil.invalid/\n" }),
    archiveOf(commit, { ...files, "app/page.tsx": "export default 2\n" }),
    archiveOf(commit, { "package.json": files["package.json"] }),
  ]
  for (const [index, archive] of cases.entries()) {
    const variant = await fakeGitHub(repo, [{ ...release, archive }], "v3.0.0")
    await expect(gitHub({ api: variant.api, repo, key: key.publicKey }).download(commit, join(dir, String(index)), tree)).rejects.toThrow(
      "is not the tree its signed tag names",
    )
    await variant.close()
  }
})

test("the download matches and the token never reaches the download server", async () => {
  const gh = gitHub({ api: fake.api, repo, key: key.publicKey, token: "test-token-value" })
  await gh.download(commit, join(dir, "release"), (await gh.signedTag("v3.0.0")).tree)
  expect(readFileSync(join(dir, "release", "app", "page.tsx"), "utf8")).toBe(files["app/page.tsx"])
  expect(fake.seen.every((request) => request.authorization === "Bearer test-token-value")).toBe(true)
  expect(fake.downloadsSeen).toHaveLength(1)
  expect(fake.downloadsSeen[0].authorization).toBeUndefined()
})

test("a tree's file list is taken only when it is that tree", async () => {
  expect((await client().files(tree)).map((entry) => entry.path).toSorted()).toEqual(["app/page.tsx", "package.json"])
  const listing = treeOf(files)
  fake.answer(`/git/trees/${tree}?recursive=1`, { status: 200, body: { sha: tree, truncated: false, tree: [...listing, { path: "app/extra.txt", mode: "100644", type: "blob", sha: "e".repeat(40) }] } })
  await expect(client().files(tree)).rejects.toThrow(`GitHub's list of tree ${tree.slice(0, 7)} is not that tree`)
  fake.answer(`/git/trees/${tree}?recursive=1`, { status: 200, body: { sha: tree, truncated: true, tree: listing } })
  await expect(client().files(tree)).rejects.toThrow("listed only part")
})

test("an answer from GitHub larger than the limit is refused, with or without a length", async () => {
  fake.answer("/releases/latest", { status: 200, body: { tag_name: "v3.0.0", padding: "x".repeat(1024 * 1024) } })
  await expect(client().latest()).rejects.toThrow("larger than 1 MB")
  // No content-length: the body is cut off as it streams in.
  const endless = createServer((_request, response) => {
    response.writeHead(200, { "content-type": "application/json" })
    response.write('{"tag_name":"v3.0.0","padding":"')
    const chunk = "x".repeat(64 * 1024)
    const timer = setInterval(() => response.write(chunk), 1)
    response.on("close", () => clearInterval(timer))
  })
  await new Promise<void>((done) => endless.listen(0, "127.0.0.1", done))
  const address = endless.address()
  const api = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`
  try {
    await expect(gitHub({ api, repo, key: key.publicKey }).latest()).rejects.toThrow("larger than 1 MB")
  } finally {
    endless.closeAllConnections()
    await new Promise<void>((done) => endless.close(() => done()))
  }
})

test("GitHub down is an error, not a hang", async () => {
  await fake.close()
  await expect(gitHub({ api: "http://127.0.0.1:9", repo, key: releaseKey }).latest()).rejects.toThrow()
  fake = await fakeGitHub(repo, [], null)
  expect(await gitHub({ api: fake.api, repo, key: releaseKey }).latest()).toBeNull()
  expect(existsSync(join(dir, "release"))).toBe(false)
})
