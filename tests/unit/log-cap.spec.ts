import { expect, test } from "@playwright/test"
import { logCap } from "../../lib/log-cap"

test("a noisy source writes only so many log lines a minute", () => {
  let now = 60_000 * 100
  const may = logCap(3, () => now)
  expect([1, 2, 3, 4, 5].map(() => may())).toEqual([true, true, true, false, false])
  now += 59_000
  expect(may()).toBe(false)
  now += 60_000
  expect([may(), may(), may(), may()]).toEqual([true, true, true, false])
})
