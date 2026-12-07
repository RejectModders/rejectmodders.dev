import { expect, test } from "@playwright/test"
import { readFileSync } from "node:fs"
import { createPublicKey } from "node:crypto"
import { gitObjectSha, isNewer, parseVersion, printable, readReleaseKey, signedCommit } from "../../../scripts/update/tag.mjs"
import { commitOf, expiry, pgpSign, subpacket, tagText, throwawayKey } from "./helpers"

// GitHub's answer for the real v2.1.1 tag, read once with `gh api` and kept here.
const real = JSON.parse(readFileSync("tests/unit/update/fixtures/v2.1.1-tag.json", "utf8"))
const releaseKey = readReleaseKey("scripts/update/release-key.pem")
const realParts = { key: releaseKey, tag: "v2.1.1", refSha: real.ref.object.sha, payload: real.tag.verification.payload, signature: real.tag.verification.signature }

test("the real v2.1.1 tag verifies against the pinned key and names its commit, but no tree", () => {
  expect(releaseKey.asymmetricKeyDetails?.modulusLength).toBe(4096)
  expect(signedCommit(realParts)).toEqual({ commit: "f2a2f8458a35f18c846d49b6bd19d91b30ac3a3a", tree: null })
})

test("a tag made by git tag -s with a tree line gives its commit and tree", () => {
  // Made with the commands in docs/deployment.md by a throwaway GPG key; see the fixture's "about".
  const made = JSON.parse(readFileSync("tests/unit/update/fixtures/v1.2.3-tree-tag.json", "utf8"))
  const parts = { tag: "v1.2.3", refSha: made.ref.object.sha, payload: made.tag.verification.payload, signature: made.tag.verification.signature }
  expect(signedCommit({ ...parts, key: createPublicKey(made.key) })).toEqual({ commit: made.commit, tree: made.tree })
  expect(() => signedCommit({ ...parts, key: releaseKey })).toThrow("is not the release key's")
  // Two tree lines name no one tree.
  const key = throwawayKey()
  const text = tagText("v3.0.0", commitOf("v3.0.0"), `v3.0.0\n\ntree ${"a".repeat(40)}\ntree ${"b".repeat(40)}`)
  const signature = pgpSign(text, key.privateKey)
  expect(signedCommit({ tag: "v3.0.0", refSha: gitObjectSha("tag", text + signature), payload: text, signature, key: key.publicKey }).tree).toBeNull()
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
  expect(signedCommit({ ...parts, key: other.publicKey }).commit).toBe(commit)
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
  // A tag line with terminal controls and a bidi override comes back without them.
  const text = tagText("x\u009b2K\u009b1G[update] installed v9.9.9 \u202eexe.txt", commitOf("v3.0.0"))
  let said = ""
  try {
    signedCommit({ tag: "v3.0.0", ...sign(text) })
  } catch (error) {
    said = (error as Error).message
  }
  expect(said).toContain("not v3.0.0")
  expect(said).not.toMatch(/[\u0080-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/)
})

test("printable drops control, format and bidi characters", () => {
  expect(printable("a\u0007b\tc\r\nd")).toBe("a b c d")
  expect(printable("a\u009b2Kb\u202ec\u2066d\u200be\u0007f\u00adg\ufeffh")).toBe("a 2Kb c d e f g h")
  expect(printable("v1.2.3 plain text")).toBe("v1.2.3 plain text")
})

test("the signature's hashed subpackets: made in the past, not expired, no unknown critical one", () => {
  const key = throwawayKey()
  const text = tagText("v3.0.0", commitOf("v3.0.0"))
  const now = 1_796_536_759_000 + 60_000
  const check = (options: Parameters<typeof pgpSign>[2], at = now) => {
    const signature = pgpSign(text, key.privateKey, options)
    return () => signedCommit({ tag: "v3.0.0", refSha: gitObjectSha("tag", text + signature), payload: text, signature, key: key.publicKey, now: at })
  }
  expect(check({})().commit).toBe(commitOf("v3.0.0"))
  // gpg puts the issuer fingerprint (33) there; a critical one is still understood, an unknown one only when not critical.
  expect(check({ extra: Buffer.concat([subpacket(0x80 | 33, Buffer.alloc(21, 4)), subpacket(20, Buffer.alloc(8))]) })().commit).toBe(commitOf("v3.0.0"))
  expect(check({ extra: subpacket(0x80 | 20, Buffer.alloc(8)) })).toThrow("has a critical subpacket (20) this check does not know")
  expect(check({ extra: subpacket(0x80 | 99, Buffer.alloc(1)) })).toThrow("critical subpacket (99)")
  expect(check({ created: null })).toThrow("carries no time it was made")
  // Made ten minutes ahead of the server's clock; five minutes of slack is allowed.
  expect(check({}, 1_796_536_759_000 - 10 * 60_000)).toThrow("was made in the future")
  expect(check({}, 1_796_536_759_000 - 4 * 60_000)().commit).toBe(commitOf("v3.0.0"))
  expect(check({ extra: expiry(3600) }, 1_796_536_759_000 + 3600_000)).toThrow("has expired")
  expect(check({ extra: expiry(3600) }, 1_796_536_759_000 + 3599_000)().commit).toBe(commitOf("v3.0.0"))
  expect(check({ extra: expiry(0) }, now + 10 * 365 * 86_400_000)().commit).toBe(commitOf("v3.0.0"))
  // A subpacket that claims more bytes than the area has.
  expect(check({ extra: Buffer.from([50, 20, 1]) })).toThrow("is damaged")
})

test("only a v4 RSA signature of a binary document with SHA-256 or stronger is taken", () => {
  const key = throwawayKey()
  const text = tagText("v3.0.0", commitOf("v3.0.0"))
  const check = (signature: string) => signedCommit({ tag: "v3.0.0", refSha: gitObjectSha("tag", text + signature), payload: text, signature, key: key.publicKey })
  expect(check(pgpSign(text, key.privateKey, { hash: 10 })).commit).toBe(commitOf("v3.0.0"))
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
