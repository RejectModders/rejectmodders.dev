// Stand-ins for the updater's tests: GitHub's API and download server, an npm
// registry, tags signed with a throwaway key, and archives made the way git
// archive makes them. Everything listens on 127.0.0.1; nothing leaves this machine.
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto"
import { createServer, type Server } from "node:http"
import { gzipSync } from "node:zlib"
import { gitObjectSha, treeId } from "../../../scripts/update/tag.mjs"

export type Files = Record<string, string | Buffer>

/** A throwaway RSA key, smaller than the owner's so the tests stay quick. */
export function throwawayKey() {
  return generateKeyPairSync("rsa", { modulusLength: 2048 })
}

/** One hashed subpacket: its length, type (0x80 marks it critical) and body. */
export const subpacket = (type: number, body: Buffer) => Buffer.concat([Buffer.from([body.length + 1, type]), body])
const seconds = (value: number) => {
  const bytes = Buffer.alloc(4)
  bytes.writeUInt32BE(value)
  return bytes
}
/** A signature's expiry subpacket, in seconds after it was made. */
export const expiry = (value: number) => subpacket(3, seconds(value))

/**
 * An OpenPGP v4 RSA signature of text, armored as git stores it in a tag (RFC
 * 4880, 5.2.3). created is in seconds, null for none; extra goes in the hashed
 * subpackets after the creation time.
 */
export function pgpSign(text: string, privateKey: KeyObject, { type = 0, hash = 8, created = 1_796_536_759 as number | null, extra = Buffer.alloc(0) } = {}) {
  const hashed = Buffer.concat([created === null ? Buffer.alloc(0) : subpacket(2, seconds(created)), extra])
  const head = Buffer.concat([Buffer.from([4, type, 1, hash, 0, hashed.length]), hashed])
  const trailer = Buffer.alloc(6)
  trailer[0] = 4
  trailer[1] = 0xff
  trailer.writeUInt32BE(head.length, 2)
  const signed = Buffer.concat([Buffer.from(text), head, trailer])
  const name = { 2: "sha1", 8: "sha256", 10: "sha512" }[hash] ?? "sha256"
  let value = sign(name, signed, privateKey)
  while (value[0] === 0) value = value.subarray(1)
  const bits = value.length * 8 - Math.clz32(value[0]) + 24
  const body = Buffer.concat([head, Buffer.from([0, 0]), createHash(name).update(signed).digest().subarray(0, 2), Buffer.from([bits >> 8, bits & 0xff]), value])
  const header = body.length < 192 ? Buffer.from([0xc2, body.length]) : Buffer.from([0xc2, ((body.length - 192) >> 8) + 192, (body.length - 192) & 0xff])
  const base64 = Buffer.concat([header, body]).toString("base64").match(/.{1,64}/g)!.join("\n")
  return `-----BEGIN PGP SIGNATURE-----\n\n${base64}\n-----END PGP SIGNATURE-----\n`
}

/** The text a signed tag carries before its signature. */
export const tagText = (tag: string, commit: string, message = tag) =>
  `object ${commit}\ntype commit\ntag ${tag}\ntagger Owner <owner@example.invalid> 1796536759 -0600\n\n${message}\n`

/** The message of a release tag: its name, then the tree of its files, as docs/deployment.md has the owner make it. */
export const releaseMessage = (tag: string, files: Files) => `${tag}\n\ntree ${treeId(treeOf(files))}`

/** A made up commit id for a release. */
export const commitOf = (tag: string) => createHash("sha1").update(`commit ${tag}`).digest("hex")

export const mainHead = "1234abcd".repeat(5)

// ----- Archives -----

const octal = (value: number, length: number) => `${value.toString(8).padStart(length - 1, "0")}\0`

export type Entry = { name: string; content?: string | Buffer; type?: string; linkname?: string; mode?: number }

/** One ustar entry with its header. */
export function tarEntry({ name, content = "", type = "0", linkname = "", mode = type === "5" ? 0o755 : 0o644 }: Entry) {
  const data = Buffer.from(content)
  const header = Buffer.alloc(512)
  header.write(name, 0, 100)
  header.write(octal(mode, 8), 100)
  header.write(octal(0, 8), 108)
  header.write(octal(0, 8), 116)
  header.write(octal(data.length, 12), 124)
  header.write(octal(1_700_000_000, 12), 136)
  header.write("        ", 148)
  header.write(type, 156)
  header.write(linkname, 157, 100)
  header.write("ustar\u000000", 257)
  let sum = 0
  for (const byte of header) sum += byte
  header.write(`${octal(sum, 7)} `, 148)
  return Buffer.concat([header, data, Buffer.alloc((512 - (data.length % 512)) % 512)])
}

/** An archive the way GitHub makes one: every file under one top folder. Extra entries go in as they are. */
export function archiveOf(commit: string, files: Files, extra: Entry[] = []) {
  const top = `owner-site-${commit.slice(0, 7)}/`
  return gzipSync(
    Buffer.concat([
      tarEntry({ name: top, type: "5" }),
      ...Object.entries(files).map(([path, content]) => tarEntry({ name: `${top}${path}`, content })),
      ...extra.map(tarEntry),
      Buffer.alloc(1024),
    ]),
  )
}

/** The tree GitHub's API lists for a commit's files. */
export const treeOf = (files: Files) =>
  Object.entries(files).map(([path, content]) => ({ path, mode: "100644", type: "blob", sha: gitObjectSha("blob", Buffer.from(content)) }))

// ----- GitHub -----

function listen(server: Server) {
  return new Promise<string>((done) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address()
      done(`http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`)
    }),
  )
}

const close = (server: Server) => new Promise<void>((done) => server.close(() => done()))

export type Release = { tag: string; files: Files; signer: KeyObject; archive?: Buffer; text?: string }
type Answer = { status: number; body?: unknown; headers?: Record<string, string> }

/**
 * GitHub's API for one repository, and the download server it sends tarballs
 * on to. Each release has an annotated tag signed by its signer whose message
 * names the tree of its files, a commit on main and that tree's listing.
 * answer() replaces the reply to one path.
 */
export async function fakeGitHub(repo: string, releases: Release[], latest: string | null) {
  const seen: { path: string; authorization?: string }[] = []
  const downloadsSeen: { path: string; authorization?: string }[] = []
  const answers = new Map<string, Answer>()
  const byCommit = new Map(releases.map((release) => [commitOf(release.tag), release]))

  const downloads = createServer((request, response) => {
    downloadsSeen.push({ path: request.url ?? "", authorization: request.headers.authorization })
    const release = byCommit.get((request.url ?? "").replace("/archive/", ""))
    if (!release) return void response.writeHead(404).end()
    response.writeHead(200, { "content-type": "application/x-gzip" }).end(release.archive ?? archiveOf(commitOf(release.tag), release.files))
  })
  const downloadsAt = await listen(downloads)

  const api = createServer((request, response) => {
    const path = request.url ?? ""
    seen.push({ path, authorization: request.headers.authorization })
    const reply = ({ status, body, headers }: Answer) =>
      void response.writeHead(status, { "content-type": "application/json", ...headers }).end(body === undefined ? "" : JSON.stringify(body))
    const given = answers.get(path)
    if (given) return reply(given)
    const base = `/repos/${repo}`
    if (path === `${base}/releases/latest`) return reply(latest ? { status: 200, body: { tag_name: latest } } : { status: 404, body: {} })
    if (path === `${base}/git/ref/heads/main`) return reply({ status: 200, body: { ref: "refs/heads/main", object: { type: "commit", sha: mainHead } } })
    if (path.startsWith(`${base}/compare/${mainHead}...`)) return reply({ status: 200, body: { status: "behind" } })
    for (const release of releases) {
      const commit = commitOf(release.tag)
      const text = release.text ?? tagText(release.tag, commit, releaseMessage(release.tag, release.files))
      const signature = pgpSign(text, release.signer)
      const sha = gitObjectSha("tag", text + signature)
      const treeSha = treeId(treeOf(release.files))
      if (path === `${base}/git/ref/tags/${release.tag}`) return reply({ status: 200, body: { ref: `refs/tags/${release.tag}`, object: { type: "tag", sha } } })
      if (path === `${base}/git/tags/${sha}`) {
        return reply({ status: 200, body: { sha, tag: release.tag, verification: { verified: true, reason: "valid", payload: text, signature } } })
      }
      if (path === `${base}/git/trees/${treeSha}?recursive=1`) return reply({ status: 200, body: { sha: treeSha, truncated: false, tree: treeOf(release.files) } })
      if (path === `${base}/tarball/${commit}`) return reply({ status: 302, headers: { location: `${downloadsAt}/archive/${commit}` } })
    }
    reply({ status: 404, body: { message: "Not Found" } })
  })
  const apiAt = await listen(api)

  return {
    api: apiAt,
    seen,
    downloadsSeen,
    answer: (path: string, reply: Answer) => void answers.set(`/repos/${repo}${path}`, reply),
    close: () => Promise.all([close(api), close(downloads)]),
  }
}

// ----- npm -----

/** A package tarball as the registry serves it. */
const packageTarball = (name: string) =>
  gzipSync(Buffer.concat([tarEntry({ name: "package/package.json", content: JSON.stringify({ name, version: "1.0.0" }) }), Buffer.alloc(1024)]))

const integrity = (bytes: Buffer) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`

/**
 * A registry with two packages, prod-pkg and dev-pkg, and the audit endpoint.
 * advisories is what the audit answers; set it to make a package vulnerable.
 * With packagesDown the audit still answers but every package fails, as when
 * the registry goes away between the audit and npm ci.
 */
export async function fakeRegistry() {
  const tarballs: Record<string, Buffer> = { "prod-pkg": packageTarball("prod-pkg"), "dev-pkg": packageTarball("dev-pkg") }
  const state = { advisories: {} as Record<string, unknown[]>, audits: 0, packagesDown: false }
  const server = createServer((request, response) => {
    request.resume()
    request.on("end", () => {
      const url = request.url ?? ""
      if (state.packagesDown && !url.startsWith("/-/npm/v1/security/")) return void response.writeHead(503).end()
      const file =/^\/([a-z-]+)\/-\/[a-z-]+-1\.0\.0\.tgz$/.exec(url)
      if (file && tarballs[file[1]]) return void response.end(tarballs[file[1]])
      if (url.startsWith("/-/npm/v1/security/advisories/bulk")) {
        state.audits++
        return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(state.advisories))
      }
      const doc = /^\/([a-z-]+)$/.exec(url)
      if (doc && tarballs[doc[1]]) {
        const name = doc[1]
        const dist = { tarball: `${at}/${name}/-/${name}-1.0.0.tgz`, integrity: integrity(tarballs[name]) }
        return void response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ name, "dist-tags": { latest: "1.0.0" }, versions: { "1.0.0": { name, version: "1.0.0", dist } } }))
      }
      response.writeHead(404, { "content-type": "application/json" }).end("{}")
    })
  })
  const at = await listen(server)

  /** package.json and package-lock.json of a site at version that needs both packages. */
  function project(version: string) {
    const needs = { dependencies: { "prod-pkg": "1.0.0" }, devDependencies: { "dev-pkg": "1.0.0" } }
    const entry = (name: string, dev: boolean) => ({ version: "1.0.0", resolved: `${at}/${name}/-/${name}-1.0.0.tgz`, integrity: integrity(tarballs[name]), ...(dev ? { dev } : {}) })
    return {
      "package.json": `${JSON.stringify({ name: "site", version, private: true, scripts: { build: "node build.mjs" }, ...needs }, null, 2)}\n`,
      "package-lock.json": `${JSON.stringify(
        {
          name: "site",
          version,
          lockfileVersion: 3,
          requires: true,
          packages: { "": { name: "site", version, ...needs }, "node_modules/prod-pkg": entry("prod-pkg", false), "node_modules/dev-pkg": entry("dev-pkg", true) },
        },
        null,
        2,
      )}\n`,
    }
  }

  return { at, state, project, close: () => close(server) }
}
