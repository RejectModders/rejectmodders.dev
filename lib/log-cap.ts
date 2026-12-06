// Lets a noisy source write only so many log lines a minute, so a flood of them
// cannot push the lines that matter out of a small rotating log.
export function logCap(perMinute: number, now: () => number = Date.now) {
  let minute = -1
  let used = 0
  return () => {
    const current = Math.floor(now() / 60_000)
    if (current !== minute) {
      minute = current
      used = 0
    }
    return ++used <= perMinute
  }
}
