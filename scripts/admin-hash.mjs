// npm run admin:hash [-- --totp]
//
// Asks for the owner's password without showing it and prints the values for
// the server environment: ADMIN_PASSWORD_HASH and a fresh
// ADMIN_SESSION_SECRET (and ADMIN_TOTP_SECRET with --totp). The password
// itself is never printed or written anywhere. Piped input (one line) works
// too, for password managers.
import { randomBytes, scrypt } from "node:crypto"

const N = 32768
const r = 8
const p = 1
const MIN = 12
const MAX = 1024

function readPiped() {
  return new Promise((done) => {
    let text = ""
    process.stdin.setEncoding("utf8")
    process.stdin.on("data", (c) => (text += c))
    process.stdin.on("end", () => done(text.split(/\r?\n/)[0]))
  })
}

function readHidden(prompt) {
  return new Promise((done) => {
    process.stderr.write(prompt)
    const stdin = process.stdin
    let text = ""
    stdin.setRawMode(true)
    stdin.setEncoding("utf8")
    stdin.resume()
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          stdin.setRawMode(false)
          stdin.pause()
          stdin.off("data", onData)
          process.stderr.write("\n")
          return done(text)
        }
        if (ch === "\u0003") {
          stdin.setRawMode(false)
          process.stderr.write("\n")
          process.exit(130)
        }
        if (ch === "\u007f" || ch === "\b") text = [...text].slice(0, -1).join("")
        else if (ch >= " ") text += ch
      }
    }
    stdin.on("data", onData)
  })
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
const base32 = (bytes) => {
  const bits = [...bytes].map((b) => b.toString(2).padStart(8, "0")).join("")
  return (bits.match(/.{1,5}/g) ?? []).map((c) => BASE32[parseInt(c.padEnd(5, "0"), 2)]).join("")
}

const fail = (message) => {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

let password
if (process.stdin.isTTY) {
  password = await readHidden("Owner password: ")
  const again = await readHidden("Same password again: ")
  if (again !== password) fail("The two passwords differ. Nothing was printed.")
} else {
  password = await readPiped()
}
const length = [...password].length
if (length < MIN) fail(`Use at least ${MIN} characters. A long passphrase is best.`)
if (length > MAX) fail(`Use at most ${MAX} characters.`)

const salt = randomBytes(16)
const key = await new Promise((done, reject) =>
  scrypt(password.normalize("NFC"), salt, 32, { N, r, p, maxmem: 256 * N * r * p }, (err, k) => (err ? reject(err) : done(k))),
)
password = ""

process.stdout.write(`ADMIN_PASSWORD_HASH=scrypt:${N}:${r}:${p}:${salt.toString("base64url")}:${key.toString("base64url")}\n`)
process.stdout.write(`ADMIN_SESSION_SECRET=${randomBytes(32).toString("base64url")}\n`)
if (process.argv.includes("--totp")) {
  const secret = base32(randomBytes(20))
  process.stdout.write(`ADMIN_TOTP_SECRET=${secret}\n`)
  process.stderr.write(`Add it to an authenticator app with this address (as a QR code or by hand):\notpauth://totp/RejectOS:owner?secret=${secret}&issuer=RejectOS&digits=6&period=30\n`)
}
process.stderr.write("Put these in the server environment, not in the repository. Changing the session secret signs out every session.\n")
