import { spawnSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

// Stands in for Lighthouse: LOST never gives a result, SLOW is over budget once and then gives none.
const FAKE = `
const fs = require("node:fs")
const path = new URL(process.argv[2]).pathname
const slow = path === process.env.SLOW
const seen = __dirname + "/slow" + process.argv.includes("--preset=desktop")
const lost = path === process.env.LOST || (slow && fs.existsSync(seen))
if (slow) fs.writeFileSync(seen, "")
const category = (id, score) => [id, { id, score, auditRefs: [] }]
fs.writeFileSync(process.argv.find((a) => a.startsWith("--output-path=")).slice(14), JSON.stringify({
  runtimeError: lost ? { message: "NO_NAVSTART" } : undefined,
  categories: Object.fromEntries([category("performance", slow ? 0.5 : 1), category("accessibility", 1), category("best-practices", 1), category("seo", 1)]),
  audits: {},
}))
`

function check(env: Record<string, string>) {
  test.slow() // Starts Node about 15 times.
  const cli = test.info().outputPath("lighthouse.cjs")
  writeFileSync(cli, FAKE)
  const run = spawnSync(process.execPath, ["scripts/lighthouse.mjs", "http://localhost:1"], {
    env: { ...process.env, LIGHTHOUSE_CLI: cli, ATTEMPTS: "2", ...env },
    encoding: "utf8",
  })
  return { ...run, rows: run.stdout.match(/^(mobile|desktop) /gm) }
}

test("a page Lighthouse cannot measure fails the check, and the other pages are still measured", () => {
  const run = check({ LOST: "/about" })
  expect(run.status).toBe(1)
  expect(run.stderr.match(/\/about could not be measured/g)).toHaveLength(2)
  expect(run.rows).toHaveLength(10)
})

test("a result from before a failed try is kept", () => {
  const run = check({ SLOW: "/contact" })
  expect(run.status).toBe(1)
  expect(run.stderr.match(/performance 50 is under 90/g)).toHaveLength(2)
  expect(run.rows).toHaveLength(12)
})
