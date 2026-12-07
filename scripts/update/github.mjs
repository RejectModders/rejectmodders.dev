// The updater's side of GitHub's public API: the latest release, its signed
// tag, whether its commit is on main, the commit's files and its tarball.
//
// The tarball and the commit's tree come by different routes (the download
// server and the API), and every unpacked file has to be one the tree lists,
// with the same contents, and every listed file has to be there. So an archive
// changed on the way, or with a file added (an .npmrc pointing npm elsewhere,
// say) or left out, is refused. The token, when there is one, goes only to the
// API address; fetch drops it when GitHub sends the download on elsewhere.
import { closeSync, constants, mkdirSync, openSync, readdirSync, readFileSync, readlinkSync } from "node:fs"
import { join } from "node:path"
import { Readable } from "node:stream"
import { gitObjectSha, signedCommit } from "./tag.mjs"
import { tarLimits, unpackTarball } from "./tarball.mjs"

const sha40 = /^[0-9a-f]{40}$/

/** Where releases come from, for the start and for the admin's check. */
export const releaseSource = { api: "https://api.github.com", repo: "RejectModders/rejectmodders.dev" }

/**
 * Every file and link under dir, as paths relative to it with forward
 * slashes. A link is listed as itself and never followed.
 * @param {string} dir
 * @param {string} [prefix]
 * @returns {string[]}
 */
export function filesIn(dir, prefix = "") {
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name
    return entry.isDirectory() ? filesIn(dir, path) : [path]
  })
}

/** A file's bytes, or for a link where it points, read without following a link. @param {string} path */
function contentOf(path) {
  let fd = 0
  try {
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0))
  } catch (error) {
    if (/** @type {NodeJS.ErrnoException} */ (error).code === "ELOOP") return Buffer.from(readlinkSync(path))
    throw error
  }
  try {
    // The comment keeps the admin's build (which imports this file for the check) from tracing the whole folder.
    return readFileSync(/* turbopackIgnore: true */ fd)
  } finally {
    closeSync(fd)
  }
}

/** @typedef {{ path: string, type: string, sha: string }} TreeEntry */

/**
 * How the files in dir differ from a commit's tree as GitHub lists it: one
 * line per file, none when they match.
 * @param {string} dir
 * @param {TreeEntry[]} entries
 * @returns {string[]}
 */
export function treeDifferences(dir, entries) {
  const blobs = entries.filter((entry) => entry?.type === "blob" && typeof entry.path === "string" && typeof entry.sha === "string")
  const listed = new Map(blobs.map((entry) => [entry.path, entry.sha]))
  /** @type {string[]} */
  const problems = []
  const seen = new Set()
  for (const path of filesIn(dir)) {
    const sha = listed.get(path)
    if (!sha) {
      problems.push(`${path} is not in the commit`)
      continue
    }
    seen.add(path)
    if (gitObjectSha("blob", contentOf(join(dir, ...path.split("/")))) !== sha) problems.push(`${path} differs from the commit`)
  }
  for (const path of listed.keys()) if (!seen.has(path)) problems.push(`${path} is missing`)
  return problems
}

/** Text from GitHub for the log: one line, no control characters, not too long. @param {unknown} value */
const plain = (value) => String(value ?? "").replaceAll(/[\u0000-\u001f\u007f]+/g, " ").slice(0, 100)

/**
 * @param {{ api: string, repo: string, key: import("node:crypto").KeyObject, token?: string, signal?: AbortSignal, limits?: import("./tarball.mjs").TarLimits }} options
 *   key is the release key that tags must be signed with
 */
export function gitHub({ api, repo, token, signal, key, limits = tarLimits }) {
  /** @type {Record<string, string>} */
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "rejectmodders-updater",
  }
  if (token) headers.Authorization = `Bearer ${token}`

  /** @param {string} path @param {number} [ms] */
  const get = (path, ms = 30_000) => {
    const timeout = AbortSignal.timeout(ms)
    return fetch(`${api}/repos/${repo}${path}`, { headers, signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  }

  /** @param {string} path @param {number} [ms] */
  async function json(path, ms) {
    const response = await get(path, ms)
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`GitHub answered ${response.status} for ${path.split("?")[0]}.`)
    }
    return response.json()
  }

  /** The latest release's tag, or null when there is none. */
  async function latest() {
    const response = await get("/releases/latest")
    if (response.status === 404) {
      await response.body?.cancel()
      return null
    }
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`GitHub answered ${response.status} for the latest release.`)
    }
    return plain((await response.json())?.tag_name)
  }

  /**
   * The commit of tag, once its tag is proven: asked for by its exact ref,
   * refs/tags/<tag>, so no branch of the same name can answer; an annotated
   * tag, not a lightweight one; GitHub calls it verified; and the signature
   * holds against the pinned key here.
   * @param {string} tag
   */
  async function signedTag(tag) {
    const ref = await json(`/git/ref/tags/${encodeURIComponent(tag)}`)
    if (ref?.ref !== `refs/tags/${tag}`) throw new Error(`GitHub gave another ref for ${tag}.`)
    if (ref?.object?.type !== "tag") throw new Error(`The tag ${tag} is not an annotated tag, so it carries no signature.`)
    const refSha = String(ref.object.sha ?? "")
    if (!sha40.test(refSha)) throw new Error(`GitHub gave no tag object for ${tag}.`)
    const object = await json(`/git/tags/${refSha}`)
    if (object?.sha !== refSha) throw new Error(`GitHub gave another tag object for ${tag}.`)
    if (object?.verification?.verified !== true) throw new Error(`GitHub does not call the signature of ${tag} verified (${plain(object?.verification?.reason)}).`)
    return signedCommit({ tag, refSha, payload: object.verification.payload, signature: object.verification.signature, key })
  }

  /**
   * Throws unless commit is main's head or one before it. Main's head is read
   * by its full ref and compared by sha, because a short name in a compare
   * could be taken for a tag called main; such a tag refuses the release.
   * @param {string} tag
   * @param {string} commit
   */
  async function onMain(tag, commit) {
    const shadow = await get("/git/ref/tags/main")
    await shadow.body?.cancel()
    if (shadow.status === 200) throw new Error(`A tag is named main, like the branch, so ${tag} cannot be checked against main.`)
    if (shadow.status !== 404) throw new Error(`GitHub answered ${shadow.status} when asked for a tag named main.`)
    const head = await json("/git/ref/heads/main")
    const headSha = head?.ref === "refs/heads/main" && head?.object?.type === "commit" ? String(head.object.sha ?? "") : ""
    if (!sha40.test(headSha)) throw new Error("GitHub gave no commit for the main branch.")
    const compared = await json(`/compare/${headSha}...${commit}`)
    if (compared?.status !== "behind" && compared?.status !== "identical") throw new Error(`The commit of ${tag} is not on main.`)
  }

  /**
   * GitHub's list of a commit's files, with the git hash of each.
   * @param {string} commit
   * @returns {Promise<TreeEntry[]>}
   */
  async function tree(commit) {
    const record = await json(`/git/commits/${commit}`)
    const treeSha = String(record?.tree?.sha ?? "")
    if (record?.sha !== commit || !sha40.test(treeSha)) throw new Error(`GitHub's record of commit ${commit.slice(0, 7)} names another commit.`)
    const listing = await json(`/git/trees/${treeSha}?recursive=1`, 60_000)
    // A tree too big for one answer comes back cut short, and then not every file could be checked.
    if (listing?.truncated !== false || !Array.isArray(listing.tree)) throw new Error(`GitHub listed only part of commit ${commit.slice(0, 7)}.`)
    return listing.tree
  }

  /**
   * The commit's files into dest, an empty folder: the tarball unpacked here,
   * then every file checked against entries, the commit's tree.
   * @param {string} commit
   * @param {string} dest
   * @param {TreeEntry[]} entries
   */
  async function download(commit, dest, entries) {
    const response = await get(`/tarball/${commit}`, 300_000)
    if (!response.ok || !response.body) {
      await response.body?.cancel()
      throw new Error(`GitHub answered ${response.status} for the download.`)
    }
    if (Number(response.headers.get("content-length")) > limits.downloadBytes) {
      await response.body.cancel()
      throw new Error(`The download is larger than ${limits.downloadBytes / 1024 / 1024} MB.`)
    }
    mkdirSync(dest, { recursive: true })
    await unpackTarball(Readable.fromWeb(/** @type {import("node:stream/web").ReadableStream} */ (response.body)), dest, limits)
    const differences = treeDifferences(dest, entries)
    if (differences.length > 0) {
      const more = differences.length > 5 ? `, and ${differences.length - 5} more` : ""
      throw new Error(`The download does not match commit ${commit.slice(0, 7)}: ${differences.slice(0, 5).map(plain).join("; ")}${more}.`)
    }
  }

  return { latest, signedTag, onMain, tree, download }
}
