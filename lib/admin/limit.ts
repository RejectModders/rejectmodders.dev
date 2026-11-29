// Sign in limits. Each visitor address gets a few free tries, then has to wait
// twice as long after every further failure. A ceiling on failures from all
// addresses together means that even forged or rented addresses cannot turn
// into a fast brute force. Past the ceiling sign in slows down to one attempt
// every 30 seconds instead of stopping, so nobody can shut the owner out for
// an hour. Browsers that signed in before (a signed cookie only the server
// can make) use their own lane with its own keys and ceiling, which strangers
// cannot fill.
import { isIP } from "node:net"

export const FREE_TRIES = 5
export const MAX_WAIT = 15 * 60_000
export const FORGET_AFTER = 60 * 60_000
export const GLOBAL_FAILURES = 100
export const SLOW_EVERY = 30_000
const GLOBAL_WINDOW = 60 * 60_000
const MAX_KEYS = 5000
const MAX_IN_FLIGHT = 4
const DEVICE = "device:"

interface Entry {
  failures: number
  last: number
}

export const waitFor = (failures: number) => (failures < FREE_TRIES ? 0 : Math.min(MAX_WAIT, 1000 * 2 ** (failures - FREE_TRIES)))

/** The limiter key for a browser that holds a valid device cookie. */
export const deviceKey = (key: string) => DEVICE + key

export function createLimiter() {
  const keys = new Map<string, Entry>()
  const lanes = { open: { recent: [] as number[], slot: 0 }, device: { recent: [] as number[], slot: 0 } }
  const lane = (key: string) => (key.startsWith(DEVICE) ? lanes.device : lanes.open)
  const busy = new Set<string>()

  return {
    /** Milliseconds to wait before this key may try, 0 when it may try now. Past the ceiling, a 0 uses up the slow slot. */
    wait(key: string, now = Date.now()): number {
      const l = lane(key)
      while (l.recent.length && l.recent[0] <= now - GLOBAL_WINDOW) l.recent.shift()
      if (busy.has(key) || (l === lanes.open && busy.size >= MAX_IN_FLIGHT)) return 1000
      const e = keys.get(key)
      if (e && now - e.last > FORGET_AFTER) keys.delete(key)
      else if (e && e.last + waitFor(e.failures) > now) return e.last + waitFor(e.failures) - now
      if (l.recent.length >= GLOBAL_FAILURES) {
        if (l.slot + SLOW_EVERY > now) return l.slot + SLOW_EVERY - now
        l.slot = now
      }
      return 0
    },
    /** Marks one attempt as running, so parallel requests cannot share a free try. */
    begin(key: string) {
      busy.add(key)
      return () => void busy.delete(key)
    },
    fail(key: string, now = Date.now()) {
      const { recent } = lane(key)
      recent.push(now)
      if (recent.length > GLOBAL_FAILURES) recent.shift()
      const e = keys.get(key) ?? { failures: 0, last: now }
      keys.delete(key)
      keys.set(key, { failures: e.failures + 1, last: now })
      // Forged addresses could grow the map without end; drop the oldest.
      while (keys.size > MAX_KEYS) keys.delete(keys.keys().next().value!)
    },
    succeed(key: string) {
      keys.delete(key)
    },
  }
}

/** One limiter per process, shared by every route bundle. */
export function limiter() {
  const key = Symbol.for("rejectos.admin.limiter")
  const g = globalThis as unknown as Record<symbol, ReturnType<typeof createLimiter> | undefined>
  return (g[key] ??= createLimiter())
}

function expand6(ip: string): string[] | null {
  const [head, tail, extra] = ip.split("::")
  if (extra !== undefined) return null
  const left = head ? head.split(":") : []
  const right = tail ? tail.split(":") : []
  const fill = tail === undefined ? [] : Array(8 - left.length - right.length).fill("0")
  const all = [...left, ...fill, ...right]
  return all.length === 8 ? all.map((g) => g.toLowerCase().replace(/^0+(?=.)/, "")) : null
}

/**
 * Who is asking, for the limiter. Only the single header named in
 * ADMIN_CLIENT_IP_HEADER is read, and only a single valid address in it
 * counts. Anything else (missing, a list, junk) shares one "unknown" key, so
 * leaving the header out or filling it with rubbish never buys extra tries.
 * IPv6 addresses count per /64, the block one subscriber usually gets.
 */
export function clientKey(headers: Headers, header: string): string {
  const value = headers.get(header)?.trim() ?? ""
  const kind = isIP(value)
  if (kind === 4) return `ip4:${value}`
  if (kind === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(value)
    if (mapped && isIP(mapped[1]) === 4) return `ip4:${mapped[1]}`
    const groups = expand6(value.replace(/%.*$/, ""))
    if (groups) return `ip6:${groups.slice(0, 4).join(":")}::/64`
  }
  return "unknown"
}
