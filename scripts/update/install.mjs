// Putting a checked release in place of the running one while the site is
// stopped, and putting the old one back. Every file that is about to change or
// go is copied to .update/previous/ first; the state file says when files are
// in flux, so a start after a kill puts them back. The site runs from its own
// folder, so npm ci there (which deletes node_modules first) leaves no second
// copy and nothing stale. Never touched: .env files, the photo folder,
// .update/ itself, and any file neither release lists.
import { spawn } from "node:child_process"
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from "node:fs"
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { filesIn } from "./github.mjs"

/** @param {string} dir */
export function readState(dir) {
  try {
    return JSON.parse(readFileSync(join(dir, "state.json"), "utf8"))
  } catch {
    return null
  }
}

/** Written whole and renamed into place, so a kill never leaves half a file. @param {string} dir @param {unknown} state */
export function writeState(dir, state) {
  const file = join(dir, "state.json")
  writeFileSync(`${file}.tmp`, `${JSON.stringify(state, null, 2)}\n`)
  renameSync(`${file}.tmp`, file)
}

/** A path as a git tree lists one: relative, forward slashes, no way up. @param {unknown} path */
export const plainPath = (path) =>
  typeof path === "string" && path.split("/").every((part) => part !== "" && part !== "." && part !== ".." && !/[\\:\0]/.test(part))

/**
 * Which paths the updater must leave alone.
 * @param {string} root
 * @param {string} [galleryDir]
 * @returns {(path: string) => boolean}
 */
export function keeper(root, galleryDir) {
  const gallery = galleryDir ? relative(resolve(root), resolve(root, galleryDir)).split(sep).join("/") : ""
  const inside = gallery !== "" && !gallery.startsWith("..") && !isAbsolute(gallery)
  return (path) => {
    const top = path.split("/")[0]
    return (
      top.startsWith(".env") ||
      ["gallery", ".update", "node_modules", ".next"].includes(top) ||
      (inside && (path === gallery || path.startsWith(`${gallery}/`)))
    )
  }
}

/**
 * Where path is under root, after making sure no folder on the way is a link
 * or a file, so nothing is written outside the site folder.
 * @param {string} root
 * @param {string} path
 */
function placeIn(root, path) {
  const parts = path.split("/")
  for (let i = 1; i < parts.length; i++) {
    const stat = lstatSync(join(root, ...parts.slice(0, i)), { throwIfNoEntry: false })
    if (stat && !stat.isDirectory()) throw new Error(`${parts.slice(0, i).join("/")} in the site folder is not a plain folder.`)
  }
  return join(root, ...parts)
}

/** Copies a file over another without a moment where it is half written. @param {string} from @param {string} to */
function place(from, to) {
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, `${to}.update-new`)
  renameSync(`${to}.update-new`, to)
}

/** Removes the folders above a removed file that are now empty. @param {string} root @param {string} file */
function prune(root, file) {
  for (let dir = dirname(file); dir !== resolve(root) && dir.startsWith(resolve(root)); dir = dirname(dir)) {
    try {
      rmdirSync(dir)
    } catch {
      return
    }
  }
}

/**
 * Copies every existing file about to change or go to .update/previous/, and
 * returns the new release's paths that do not exist yet, which a rollback
 * removes. Nothing in the site folder changes here.
 * @param {string} root
 * @param {string[]} oldFiles
 * @param {string[]} newFiles
 * @param {(path: string) => boolean} keep
 */
export function backUp(root, oldFiles, newFiles, keep) {
  const previous = join(root, ".update", "previous")
  rmSync(previous, { recursive: true, force: true })
  mkdirSync(previous, { recursive: true })
  const fresh = new Set(newFiles)
  /** @type {string[]} */
  const added = []
  for (const path of new Set([...oldFiles, ...newFiles])) {
    if (keep(path)) continue
    const target = placeIn(root, path)
    const stat = lstatSync(target, { throwIfNoEntry: false })
    if (!stat) {
      if (fresh.has(path)) added.push(path)
    } else if (!stat.isFile()) {
      throw new Error(`${path} in the site folder is not a plain file.`)
    } else {
      place(target, join(previous, ...path.split("/")))
    }
  }
  return added
}

/**
 * Writes the new release over the old one and removes the files only the old
 * one had.
 * @param {string} root
 * @param {string} incoming the checked release
 * @param {string[]} oldFiles
 * @param {string[]} newFiles
 * @param {(path: string) => boolean} keep
 */
export function writeRelease(root, incoming, oldFiles, newFiles, keep) {
  for (const path of newFiles) if (!keep(path)) place(join(incoming, ...path.split("/")), placeIn(root, path))
  const fresh = new Set(newFiles)
  for (const path of oldFiles) {
    if (keep(path) || fresh.has(path)) continue
    const target = placeIn(root, path)
    rmSync(target, { force: true })
    prune(root, target)
  }
}

/**
 * Puts back what backUp saved and removes what the new release added. Safe
 * to run again after a kill halfway through.
 * @param {string} root
 * @param {string[]} added
 * @param {(path: string) => boolean} keep
 */
export function restore(root, added, keep) {
  for (const path of added) {
    if (!plainPath(path) || keep(path)) continue
    const target = placeIn(root, path)
    rmSync(target, { force: true })
    prune(root, target)
  }
  const previous = join(root, ".update", "previous")
  if (!existsSync(previous)) return
  for (const path of filesIn(previous)) if (!keep(path)) place(join(previous, ...path.split("/")), placeIn(root, path))
}

/**
 * Runs npm with fixed arguments and fails with the end of its output. The
 * output is kept back on success so the log stays one line a step.
 * @param {string[]} args
 * @param {{ cwd: string, env: NodeJS.ProcessEnv, minutes: number }} options
 * @returns {Promise<void>}
 */
export function npm(args, { cwd, env, minutes }) {
  return new Promise((done, fail) => {
    // The arguments are fixed words, so the shell Windows needs for npm.cmd reads nothing from outside.
    const child = spawn("npm", args, { cwd, env, shell: process.platform === "win32", stdio: ["ignore", "pipe", "pipe"], timeout: minutes * 60_000 })
    let output = ""
    const keep = (/** @type {Buffer} */ chunk) => {
      output = (output + chunk.toString()).slice(-3000)
    }
    child.stdout.on("data", keep)
    child.stderr.on("data", keep)
    child.on("error", fail)
    child.on("close", (code, signal) => {
      if (code === 0) return done()
      const tail = output.trim().split("\n").slice(-15).join("\n")
      fail(new Error(`npm ${args[0]} failed (${signal ?? `exit code ${code}`})${tail ? `:\n${tail}` : ""}`))
    })
  })
}
