// Lighthouse on the key pages, mobile and desktop, headless, against budgets.
//   LIGHTHOUSE_CLI=<folder>/node_modules/lighthouse/cli/index.js node scripts/lighthouse.mjs [address]
// scripts/install-lighthouse.sh puts Lighthouse into such a folder.
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { chromium } from "@playwright/test"

const base = (process.argv[2] ?? "http://localhost:3001").replace(/\/$/, "")
const cli = process.env.LIGHTHOUSE_CLI
if (!cli) throw new Error("Set LIGHTHOUSE_CLI to lighthouse/cli/index.js")

const PAGES = ["/", "/about", "/projects", "/projects/vulnradar", "/contact", "/terminal"]
// Kept out of search results on purpose, which Lighthouse's SEO score counts against a page.
const NOT_LISTED = ["/terminal"]
/** Compressed script bytes a page may load, in KB. */
// Raised by 5 and 10 KB with Next.js 16.5.0, whose client runtime is about 4 KB larger.
const SCRIPT_KB = { "/terminal": 210, default: 190 }
const ATTEMPTS = Number(process.env.ATTEMPTS ?? 3)

const work = mkdtempSync(join(tmpdir(), "rejectos-lighthouse-"))

function measure(path, preset) {
  const output = join(work, "report.json")
  rmSync(output, { force: true })
  const run = spawnSync(
    process.execPath,
    [cli, base + path, "--quiet", "--output=json", `--output-path=${output}`, `--chrome-flags=--headless=new${process.env.CI ? " --no-sandbox" : ""}`, ...(preset === "desktop" ? ["--preset=desktop"] : [])],
    { env: { ...process.env, CHROME_PATH: chromium.executablePath() }, encoding: "utf8", timeout: 180_000 },
  )
  let report
  try {
    report = JSON.parse(readFileSync(output, "utf8"))
  } catch {
    // On Windows the browser's folder can refuse to be deleted after the
    // report is written, so only a missing report is a failure.
    throw new Error(`Lighthouse gave no report for ${path}: ${run.stderr.slice(-600)}`)
  }
  if (report.runtimeError) throw new Error(`${path}: ${report.runtimeError.message}`)
  const score = (id) => Math.round((report.categories[id]?.score ?? 0) * 100)
  const value = (id) => report.audits[id]?.numericValue ?? 0
  const scripts = (report.audits["network-requests"]?.details?.items ?? []).filter((r) => r.resourceType === "Script")
  return {
    performance: score("performance"),
    accessibility: score("accessibility"),
    bestPractices: score("best-practices"),
    seo: score("seo"),
    lcp: Math.round(value("largest-contentful-paint")),
    cls: Number(value("cumulative-layout-shift").toFixed(3)),
    tbt: Math.round(value("total-blocking-time")),
    scriptKb: Math.round(scripts.reduce((sum, r) => sum + r.transferSize, 0) / 1024),
    failed: Object.values(report.categories)
      .filter((c) => c.id !== "performance")
      .flatMap((c) => c.auditRefs.filter((ref) => ref.weight > 0 && report.audits[ref.id].score !== null && report.audits[ref.id].score < 1).map((ref) => ref.id)),
  }
}

function broken(path, r) {
  const rules = [
    [r.performance >= 90, `performance ${r.performance} is under 90`],
    [r.accessibility >= 100, `accessibility ${r.accessibility} is under 100`],
    [r.bestPractices >= 100, `best practices ${r.bestPractices} is under 100`],
    [NOT_LISTED.includes(path) || r.seo >= 100, `SEO ${r.seo} is under 100`],
    [r.lcp <= 2500, `LCP ${r.lcp} ms is over 2500`],
    [r.cls <= 0.1, `CLS ${r.cls} is over 0.1`],
    [r.tbt <= 200, `TBT ${r.tbt} ms is over 200`],
    [r.scriptKb <= (SCRIPT_KB[path] ?? SCRIPT_KB.default), `${r.scriptKb} KB of script is over the budget`],
  ]
  return rules.filter(([ok]) => !ok).map(([, text]) => text)
}

let failures = 0
console.log("preset   page                  perf a11y  bp seo   LCP ms    CLS TBT ms  JS KB")
for (const preset of ["mobile", "desktop"]) {
  for (const path of PAGES) {
    let result
    let wrong = []
    // A busy machine can slow one run or lose its trace, so a miss or a failed run is measured again.
    for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
      try {
        result = measure(path, preset)
      } catch (error) {
        console.error(`  attempt ${attempt} gave no result: ${error.message}`)
        continue
      }
      wrong = broken(path, result)
      if (!wrong.length) break
    }
    // Counted as a failure, but the other pages are still measured.
    if (!result) {
      failures++
      console.error(`${preset.padEnd(8)} ${path} could not be measured`)
      continue
    }
    const cells = [result.performance, result.accessibility, result.bestPractices, result.seo].map((n) => String(n).padStart(4)).join("")
    console.log(`${preset.padEnd(8)} ${path.padEnd(20)}${cells} ${String(result.lcp).padStart(8)} ${String(result.cls).padStart(6)} ${String(result.tbt).padStart(6)} ${String(result.scriptKb).padStart(6)}`)
    if (wrong.length) {
      failures++
      console.error(`  over budget: ${wrong.join("; ")}${result.failed.length ? ` (audits: ${result.failed.join(", ")})` : ""}`)
    }
  }
}
try {
  rmSync(work, { recursive: true, force: true })
} catch {
  // Left in the temporary folder.
}
process.exitCode = failures ? 1 : 0
