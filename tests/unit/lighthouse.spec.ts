import { spawnSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { expect, test } from "@playwright/test"

// Stands in for Lighthouse: /about never gives a result, /contact is slow once and then gives none.
const FAKE = `
const fs = require("node:fs")
const path = new URL(process.argv[2]).pathname
const seen = __dirname + "/contact" + process.argv.includes("--preset=desktop")
const again = path === "/contact" && fs.existsSync(seen)
if (path === "/contact") fs.writeFileSync(seen, "")
const category = (id, score) => [id, { id, score, auditRefs: [] }]
fs.writeFileSync(process.argv.find((a) => a.startsWith("--output-path=")).slice(14), JSON.stringify({
  runtimeError: path === "/about" || again ? { message: "NO_NAVSTART" } : undefined,
  categories: Object.fromEntries([category("performance", path === "/contact" ? 0.5 : 1), category("accessibility", 1), category("best-practices", 1), category("seo", 1)]),
  audits: {},
}))
`

test("a page Lighthouse cannot measure fails the check without ending the report", () => {
  test.slow() // Starts Node about 20 times.
  const cli = test.info().outputPath("lighthouse.cjs")
  writeFileSync(cli, FAKE)
  const run = spawnSync(process.execPath, ["scripts/lighthouse.mjs", "http://localhost:1"], {
    env: { ...process.env, LIGHTHOUSE_CLI: cli, ATTEMPTS: "2" },
    encoding: "utf8",
  })
  expect(run.status).toBe(1)
  expect(run.stderr.match(/\/about could not be measured/g)).toHaveLength(2)
  // The result from before the failed try is kept.
  expect(run.stderr.match(/performance 50 is under 90/g)).toHaveLength(2)
  // The five other pages, on mobile and desktop.
  expect(run.stdout.match(/^(mobile|desktop) /gm)).toHaveLength(10)
})
