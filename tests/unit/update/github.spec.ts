import { expect, test } from "@playwright/test"
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { gitHub } from "../../../scripts/update/github.mjs"
import { readReleaseKey } from "../../../scripts/update/tag.mjs"
import { archiveOf, commitOf, fakeGitHub, mainHead, throwawayKey, type Release } from "./helpers"

const repo = "owner/site"
const key = throwawayKey()
const releaseKey = readReleaseKey("scripts/update/release-key.pem")
const files = { "package.json": '{"version":"3.0.0"}\n', "app/page.tsx": "export default 1\n" }
const release: Release = { tag: "v3.0.0", files, signer: key.privateKey }
const commit = commitOf("v3.0.0")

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

test("the real v2.1.1 tag passes as GitHub serves it", async () => {
  const real = JSON.parse(readFileSync("tests/unit/update/fixtures/v2.1.1-tag.json", "utf8"))
  fake.answer("/git/ref/tags/v2.1.1", { status: 200, body: real.ref })
  fake.answer(`/git/tags/${real.ref.object.sha}`, { status: 200, body: real.tag })
  expect(await gitHub({ api: fake.api, repo, key: releaseKey }).signedTag("v2.1.1")).toBe("f2a2f8458a35f18c846d49b6bd19d91b30ac3a3a")
})

test("a signed tag on main is followed to its commit, asked for by exact refs", async () => {
  const gh = client()
  expect(await gh.latest()).toBe("v3.0.0")
  expect(await gh.signedTag("v3.0.0")).toBe(commit)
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

test("a download that does not match the commit's tree is refused", async () => {
  const gh = client()
  const entries = await gh.tree(commit)
  const cases: [Buffer, string][] = [
    [archiveOf(commit, { ...files, ".npmrc": "registry=http://evil.invalid/\n" }), ".npmrc is not in the commit"],
    [archiveOf(commit, { ...files, "app/page.tsx": "export default 2\n" }), "app/page.tsx differs from the commit"],
    [archiveOf(commit, { "package.json": files["package.json"] }), "app/page.tsx is missing"],
  ]
  for (const [archive, problem] of cases) {
    const variant = await fakeGitHub(repo, [{ ...release, archive }], "v3.0.0")
    const dest = join(dir, String(cases.findIndex((item) => item[0] === archive)))
    await expect(gitHub({ api: variant.api, repo, key: key.publicKey }).download(commit, dest, entries)).rejects.toThrow(problem)
    await variant.close()
  }
})

test("the download matches and the token never reaches the download server", async () => {
  const gh = gitHub({ api: fake.api, repo, key: key.publicKey, token: "test-token-value" })
  await gh.download(commit, join(dir, "release"), await gh.tree(commit))
  expect(readFileSync(join(dir, "release", "app", "page.tsx"), "utf8")).toBe(files["app/page.tsx"])
  expect(fake.seen.every((request) => request.authorization === "Bearer test-token-value")).toBe(true)
  expect(fake.downloadsSeen).toHaveLength(1)
  expect(fake.downloadsSeen[0].authorization).toBeUndefined()
})

test("GitHub down is an error, not a hang", async () => {
  await fake.close()
  await expect(gitHub({ api: "http://127.0.0.1:9", repo, key: releaseKey }).latest()).rejects.toThrow()
  fake = await fakeGitHub(repo, [], null)
  expect(await gitHub({ api: fake.api, repo, key: releaseKey }).latest()).toBeNull()
  expect(existsSync(join(dir, "release"))).toBe(false)
})
