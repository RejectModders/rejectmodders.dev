// Times and dates as the visitor chose to read them, and the calendar's grid.
import type { Prefs } from "./options"

const formatters = new Map<string, Intl.DateTimeFormat>()

/**
 * Formats a date in the visitor's language. Making a formatter is slow and
 * clocks ask every second, so each kind is made once.
 */
export function formatDate(at: Date, options: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(options)
  let formatter = formatters.get(key)
  if (!formatter) formatters.set(key, (formatter = new Intl.DateTimeFormat([], options)))
  return formatter.format(at)
}

export function formatTime(at: Date, clock: Prefs["clock"], seconds = false, timeZone?: string) {
  return formatDate(at, {
    hour: "2-digit",
    minute: "2-digit",
    second: seconds ? "2-digit" : undefined,
    hourCycle: clock === "24" ? "h23" : clock === "12" ? "h12" : undefined,
    timeZone,
  })
}

export const longDate = (at: Date) => formatDate(at, { weekday: "long", day: "numeric", month: "long", year: "numeric" })

/** The six weeks, Sunday first, that show a month. */
export function monthGrid(year: number, month: number) {
  const lead = new Date(year, month, 1).getDay()
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - lead + i))
}

/** The same day in another month, kept inside it: 31 January moves to 28 February. */
export function addMonths(day: Date, by: number) {
  const last = new Date(day.getFullYear(), day.getMonth() + by + 1, 0).getDate()
  return new Date(day.getFullYear(), day.getMonth() + by, Math.min(day.getDate(), last))
}

/** Milliseconds as 1:02:03.4, dropping the hours until there are some. */
export function elapsed(ms: number, tenths = false) {
  const whole = Math.floor(ms / 1000)
  const two = (n: number) => String(n).padStart(2, "0")
  const hours = Math.floor(whole / 3600)
  return `${hours ? `${hours}:` : ""}${two(Math.floor(whole / 60) % 60)}:${two(whole % 60)}${tenths ? `.${Math.floor(ms / 100) % 10}` : ""}`
}
