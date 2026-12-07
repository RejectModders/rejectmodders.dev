import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import { gitObjectSha, isNewer, parseVersion, readReleaseKey, signedCommit } from "../../../scripts/update/tag.mjs"
import { commitOf, pgpSign, tagText, throwawayKey } from "./helpers"

// GitHub's answer for the real v2.1.1 tag, read once with `gh api` and kept here.
const real = JSON.parse(readFileSync("tests/unit/update/fixtures/v2.1.1-tag.json", "utf8"))
const releaseKey = readReleaseKey("scripts/update/release-key.pem")
const realParts = { key: releaseKey, tag: "v2.1.1", refSha: real.ref.object.sha, payload: real.tag.verification.payload, signature: real.tag.verification.signature }

test("the real v2.1.1 tag verifies against the pinned key and names its commit", () => {
  expect(releaseKey.asymmetricKeyDetails?.modulusLength).toBe(4096)
  expect(signedCommit(realParts)).toBe("f2a2f8458a35f18c846d49b6bd19d91b30ac3a3a")
})

test("a changed byte anywhere in the real tag is refused", () => {
  const changedText = realParts.payload.replace("v2.1.1\n", "v2.1.2\n")
  expect(() => signedCommit({ ...realParts, payload: changedText })).toThrow("is not the tag its ref points at")
  // The same change with the ref sha made to match, so only the signature can catch it.
  expect(() => signedCommit({ ...realParts, payload: changedText, refSha: gitObjectSha("tag", changedText + realParts.signature) })).toThrow()
  const message = realParts.payload.replace(/v2\.1\.1\n$/, "v2.1.1!\n")
  expect(() => signedCommit({ ...realParts, payload: message, refSha: gitObjectSha("tag", message + realParts.signature) })).toThrow(
    "is not the release key's",
  )
  const lines = realParts.signature.split("\n")
  lines[3] = lines[3].slice(0, 10) + (lines[3][10] === "A" ? "B" : "A") + lines[3].slice(11)
  const signature = lines.join("\n")
  expect(() => signedCommit({ ...realParts, signature, refSha: gitObjectSha("tag", realParts.payload + signature) })).toThrow(/signature of v2\.1\.1/)
})

test("a tag signed with another key is refused, and the real tag fails against another key", () => {
  const other = throwawayKey()
  const commit = commitOf("v9.0.0")
  const text = tagText("v9.0.0", commit)
  const signature = pgpSign(text, other.privateKey)
  const parts = { tag: "v9.0.0", refSha: gitObjectSha("tag", text + signature), payload: text, signature }
  expect(signedCommit({ ...parts, key: other.publicKey })).toBe(commit)
  expect(() => signedCommit({ ...parts, key: releaseKey })).toThrow("is not the release key's")
  expect(() => signedCommit({ ...realParts, key: other.publicKey })).toThrow("is not the release key's")
})

test("a signed tag that names another tag, or no commit, is refused", () => {
  const key = throwawayKey()
  const sign = (text: string) => {
    const signature = pgpSign(text, key.privateKey)
    return { refSha: gitObjectSha("tag", text + signature), payload: text, signature, key: key.publicKey }
  }
  // An old signed tag replayed under a newer name.
  expect(() => signedCommit({ tag: "v3.0.0", ...sign(tagText("v2.0.0", commitOf("v2.0.0"))) })).toThrow('names "v2.0.0", not v3.0.0')
  expect(() => signedCommit({ tag: "v3.0.0", ...sign(tagText("v3.0.0", commitOf("v3.0.0")).replace("type commit", "type tree")) })).toThrow("does not name a commit")
  expect(() => signedCommit({ tag: "v3.0.0", refSha: "0".repeat(40), payload: tagText("v3.0.0", commitOf("v3")), signature: "", key: key.publicKey })).toThrow("is not signed")
})

test("only a v4 RSA signature of a binary document with SHA-256 or stronger is taken", () => {
  const key = throwawayKey()
  const text = tagText("v3.0.0", commitOf("v3.0.0"))
  const check = (signature: string) => signedCommit({ tag: "v3.0.0", refSha: gitObjectSha("tag", text + signature), payload: text, signature, key: key.publicKey })
  expect(check(pgpSign(text, key.privateKey, { hash: 10 }))).toBe(commitOf("v3.0.0"))
  expect(() => check(pgpSign(text, key.privateKey, { hash: 2 }))).toThrow("uses a hash this check does not take")
  expect(() => check(pgpSign(text, key.privateKey, { type: 1 }))).toThrow("is not a signature of a binary document")
  const good = pgpSign(text, key.privateKey)
  expect(() => check(good + good)).toThrow("is not one armored OpenPGP signature")
  expect(() => check("not a signature")).toThrow("is not one armored OpenPGP signature")
})

test("versions: vX.Y.Z only, compared as numbers", () => {
  expect(parseVersion("v2.10.0")).toEqual([2, 10, 0])
  for (const tag of ["2.1.1", "v2.1", "v2.1.1-rc.1", "v02.1.1", " v2.1.1", "V2.1.1", 2]) expect(parseVersion(tag)).toBeNull()
  expect(isNewer("v2.10.0", "v2.9.9")).toBe(true)
  expect(isNewer("v2.1.1", "v2.1.1")).toBe(false)
  expect(isNewer("v2.1.0", "v2.1.1")).toBe(false)
  expect(isNewer("v3.0.0-rc.1", "v2.1.1")).toBe(false)
})
