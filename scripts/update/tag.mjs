// What counts as a release, and the check of its signed tag.
//
// A release is a tag vMAJOR.MINOR.PATCH, newer than the version running. Its
// tag must be an annotated tag signed with the owner's key, and the signature
// is checked here with node:crypto against the public key in release-key.pem.
// GitHub's own "verified" is asked as well, but it trusts any key the account
// holds, and a stolen account can add one. A new key can only arrive in a
// release signed by the old one, because the key that checks is the one
// already installed.
import { createHash, createPublicKey, verify } from "node:crypto"
import { readFileSync } from "node:fs"

/** The release key, scripts/update/release-key.pem, ready to check with. @param {string} path */
export const readReleaseKey = (path) => createPublicKey(readFileSync(path))

// A lowercase v and three numbers without leading zeros: no 1.4.0, v1.4 or v1.4.0-rc.1.
const tagPattern = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

/** @param {unknown} tag @returns {number[] | null} */
export function parseVersion(tag) {
  const match = typeof tag === "string" ? tagPattern.exec(tag) : null
  return match ? match.slice(1, 4).map(Number) : null
}

/** True when tag a names a newer version than tag b, compared as numbers. @param {unknown} a @param {unknown} b */
export function isNewer(a, b) {
  const x = parseVersion(a)
  const y = parseVersion(b)
  if (!x || !y) return false
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

/** Git's id for an object: SHA-1 over "<type> <size>\0" and its bytes. @param {string} type @param {string | Buffer} content */
export function gitObjectSha(type, content) {
  const bytes = Buffer.from(content)
  return createHash("sha1").update(`${type} ${bytes.length}\0`).update(bytes).digest("hex")
}

// OpenPGP hash algorithm numbers. SHA-1 and older are not taken.
/** @type {Record<number, string>} */
const hashes = { 8: "sha256", 9: "sha384", 10: "sha512" }

const armor = /^-----BEGIN PGP SIGNATURE-----\n(?:[A-Za-z]+: [^\n]*\n)*\n([A-Za-z0-9+/=\n]+?)\n(?:=[A-Za-z0-9+/]{4}\n)?-----END PGP SIGNATURE-----\n$/

/**
 * The body of the one signature packet in an armored signature. Anything
 * else, or anything more, is refused.
 * @param {string} armored
 */
function signaturePacket(armored) {
  const match = armor.exec(armored)
  if (!match) throw new Error("is not one armored OpenPGP signature")
  const bytes = Buffer.from(match[1].replaceAll("\n", ""), "base64")
  const first = bytes[0]
  let tag = 0
  let start = 0
  let length = 0
  if ((first & 0xc0) === 0xc0) {
    tag = first & 0x3f
    const octet = bytes[1]
    if (octet < 192) [start, length] = [2, octet]
    else if (octet < 224) [start, length] = [3, ((octet - 192) << 8) + bytes[2] + 192]
    else if (octet === 255) [start, length] = [6, bytes.readUInt32BE(2)]
    else throw new Error("uses a packet length this check does not read")
  } else if (first & 0x80) {
    tag = (first >> 2) & 0x0f
    const size = 1 << (first & 3)
    if (size > 4) throw new Error("uses a packet length this check does not read")
    ;[start, length] = [1 + size, bytes.readUIntBE(1, size)]
  }
  if (tag !== 2 || start + length !== bytes.length) throw new Error("is not exactly one signature packet")
  return bytes.subarray(start)
}

/**
 * Whether signature, armored as git stores it in a tag, is key's signature of
 * text: an OpenPGP version 4 RSA signature of a binary document (RFC 4880,
 * section 5.2.4), which is what `git tag -s` makes with an RSA key.
 * @param {string} text
 * @param {string} signature
 * @param {import("node:crypto").KeyObject} key
 */
export function signatureHolds(text, signature, key) {
  const packet = signaturePacket(signature)
  if (packet[0] !== 4) throw new Error("is not a version 4 signature")
  if (packet[1] !== 0x00) throw new Error("is not a signature of a binary document")
  if (packet[2] !== 1) throw new Error("is not an RSA signature")
  const hash = hashes[packet[3]]
  if (!hash) throw new Error("uses a hash this check does not take")
  if (key.asymmetricKeyType !== "rsa") throw new Error("cannot be checked with this key")
  const hashedEnd = 6 + packet.readUInt16BE(4)
  let at = hashedEnd + 2 + packet.readUInt16BE(hashedEnd)
  const quick = packet.subarray(at, at + 2)
  at += 2
  const bits = packet.readUInt16BE(at)
  const value = packet.subarray(at + 2)
  if (quick.length !== 2 || value.length !== Math.ceil(bits / 8)) throw new Error("is damaged")

  const trailer = Buffer.alloc(6)
  trailer[0] = 4
  trailer[1] = 0xff
  trailer.writeUInt32BE(hashedEnd, 2)
  const signed = Buffer.concat([Buffer.from(text), packet.subarray(0, hashedEnd), trailer])
  if (!createHash(hash).update(signed).digest().subarray(0, 2).equals(quick)) return false
  // OpenPGP drops leading zero bytes from the number; RSA wants the full width.
  const width = (key.asymmetricKeyDetails?.modulusLength ?? 0) / 8
  if (value.length > width) return false
  return verify(hash, signed, key, Buffer.concat([Buffer.alloc(width - value.length), value]))
}

/**
 * The commit a signed tag names, once everything holds: the tag object made
 * from text and signature is the one refSha names, the signed text names this
 * tag and a commit, and key signed it. Throws with the reason otherwise.
 * @param {{ tag: string, refSha: string, payload: string, signature: string, key: import("node:crypto").KeyObject }} parts
 */
export function signedCommit({ tag, refSha, payload, signature, key }) {
  if (typeof payload !== "string" || typeof signature !== "string" || !signature) throw new Error(`The tag ${tag} is not signed.`)
  if (gitObjectSha("tag", payload + signature) !== refSha) throw new Error(`The signed text GitHub gave for ${tag} is not the tag its ref points at.`)
  const fields = /^object ([0-9a-f]{40})\ntype commit\ntag ([^\n]+)\ntagger [^\n]+\n\n/.exec(payload)
  if (!fields) throw new Error(`The tag ${tag} does not name a commit.`)
  if (fields[2] !== tag) throw new Error(`The signed tag names ${JSON.stringify(fields[2].slice(0, 40))}, not ${tag}.`)
  let holds = false
  try {
    holds = signatureHolds(payload, signature, key)
  } catch (error) {
    throw new Error(`The signature of ${tag} ${error instanceof Error ? error.message : "cannot be read"}.`)
  }
  if (!holds) throw new Error(`The signature of ${tag} is not the release key's.`)
  return fields[1]
}
