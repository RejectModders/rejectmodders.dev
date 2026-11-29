// Checks a running site the way a search engine and a chat preview see it.
//   node scripts/seo-check.mjs [address]
// Reads addresses from the sitemap and rewrites them to the checked host, so it
// works on the live site and on a local build. No dependencies.
import addresses from "../lib/moved.json" with { type: "json" }

const SITE = "https://rejectmodders.dev"
const base = (process.argv[2] ?? SITE).replace(/\/$/, "")
// Listed on purpose although the domain does not always answer.
const MAY_BE_DOWN = ["littlerahbit.com"]

const problems = []
const notes = []
const fail = (text) => problems.push(text)

const here = (url) => url.replace(SITE, base)
const get = (url, init = {}) =>
  fetch(url, { signal: AbortSignal.timeout(20_000), ...init, headers: { "user-agent": "rejectos-site-check", ...init.headers } })
const decode = (text) => text.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
const meta = (html, key) => html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`))?.[1]

const robots = await (await get(`${base}/robots.txt`)).text()
if (!robots.includes(`Sitemap: ${SITE}/sitemap.xml`)) fail("robots.txt does not point to the sitemap")
if (!robots.includes("Disallow: /admin")) fail("robots.txt does not block /admin")

const xml = await (await get(`${base}/sitemap.xml`)).text()
const entries = [...xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]+)<\/lastmod>)?/g)]
if (!entries.length) fail("the sitemap lists nothing")

const titles = new Map()
const descriptions = new Map()
const cards = new Set()
const links = new Map()

for (const [, url, lastmod] of entries) {
  const response = await get(here(url))
  if (response.status !== 200) {
    fail(`${url} answers ${response.status}`)
    continue
  }
  const html = await response.text()
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
  const description = meta(html, "description")
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
  const headings = html.match(/<h1[\s>]/g)?.length ?? 0
  if (!title) fail(`${url} has no title`)
  else if (titles.has(title)) fail(`${url} repeats the title of ${titles.get(title)}`)
  if (!description) fail(`${url} has no description`)
  else if (descriptions.has(description)) fail(`${url} repeats the description of ${descriptions.get(description)}`)
  titles.set(title, url)
  descriptions.set(description, url)
  if (canonical !== url) fail(`${url} has the canonical ${canonical}`)
  if (headings !== 1) fail(`${url} has ${headings} h1 headings`)
  if (meta(html, "robots")?.includes("noindex")) fail(`${url} is listed but says noindex`)
  if (!lastmod || Number.isNaN(Date.parse(lastmod)) || Date.parse(lastmod) > Date.now() + 86_400_000) fail(`${url} has no usable lastmod`)
  for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const graph = JSON.parse(json)["@graph"]
      if (!Array.isArray(graph) || graph.some((node) => !node["@type"])) fail(`${url} has structured data without types`)
    } catch {
      fail(`${url} has structured data that does not parse`)
    }
  }
  const card = meta(html, "og:image")
  if (card) cards.add(card)
  else fail(`${url} has no share image`)
  for (const [, href] of html.matchAll(/<a [^>]*href="([^"#]+)/g)) {
    const link = decode(href)
    if (link.startsWith("/") && !link.startsWith("//")) links.set(base + link, url)
    else if (link.startsWith("https://")) links.set(here(link), url)
  }
}

// Photo cards are the photos themselves, so only the drawn cards have a fixed size.
for (const card of cards) {
  const response = await get(here(card))
  const bytes = Buffer.from(await response.arrayBuffer())
  if (response.status !== 200) fail(`${card} answers ${response.status}`)
  else if (new URL(card).pathname.startsWith("/og/")) {
    if (response.headers.get("content-type") !== "image/png") fail(`${card} is not a PNG`)
    else if (bytes.readUInt32BE(16) !== 1200 || bytes.readUInt32BE(20) !== 630) fail(`${card} is not 1200 by 630`)
    if (bytes.length > 600_000) fail(`${card} is ${bytes.length} bytes`)
  }
}

async function checkLink([link, from]) {
  const own = link.startsWith(base)
  try {
    const response = await get(link)
    await response.body?.cancel()
    if (response.status === 404 || response.status === 410 || response.status >= 500) fail(`broken link on ${from}: ${link} answers ${response.status}`)
    else if (!response.ok) notes.push(`not checked, ${response.status}: ${link}`)
  } catch (error) {
    const reason = error.cause?.code ?? error.cause?.message ?? error.name
    const text = `${link} (${reason}) linked from ${from}`
    // Some sites drop automated requests. A name that no longer resolves is
    // broken; any other silence from another site is only reported.
    const broken = own || (reason === "ENOTFOUND" && !MAY_BE_DOWN.includes(new URL(link).hostname))
    if (broken) fail(`broken link: ${text}`)
    else notes.push(`did not answer: ${text}`)
  }
}
const queue = [...links]
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) await checkLink(queue.shift())
}))

for (const [from, to] of addresses.moved) {
  const response = await get(base + from, { redirect: "manual" })
  const location = response.headers.get("location") ?? ""
  if (![301, 308].includes(response.status) || !location.endsWith(to)) fail(`${from} should redirect to ${to}, got ${response.status} ${location}`)
}
for (const source of addresses.gone) {
  const path = source.replace(":path*", "old/file")
  const response = await get(base + path, { redirect: "manual" })
  if (response.status !== 410) fail(`${path} should answer 410, got ${response.status}`)
}

const security = await (await get(`${base}/.well-known/security.txt`)).text()
const expires = Date.parse(security.match(/^Expires: (.+)$/m)?.[1].trim() ?? "")
if (!(expires > Date.now() + 30 * 86_400_000)) fail("security.txt expires within 30 days, or has no date")

// Field data from real visitors, when a key is set. Reported, never failing:
// a quiet site often has none.
if (process.env.PSI_API_KEY) {
  for (const strategy of ["mobile", "desktop"]) {
    const query = new URLSearchParams({ url: SITE, strategy, key: process.env.PSI_API_KEY })
    try {
      const data = await (await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${query}`, { signal: AbortSignal.timeout(90_000) })).json()
      const metrics = data.loadingExperience?.metrics
      notes.push(`field data, ${strategy}: ${metrics ? Object.entries(metrics).map(([name, m]) => `${name} ${m.percentile} ${m.category}`).join(", ") : "none yet"}`)
    } catch (error) {
      notes.push(`field data, ${strategy}: not available (${error.name})`)
    }
  }
}

console.log(`Checked ${entries.length} pages, ${cards.size} share images and ${links.size} links on ${base}.`)
for (const note of notes) console.log(`note: ${note}`)
for (const problem of problems) console.error(`problem: ${problem}`)
console.log(problems.length ? `${problems.length} problems.` : "No problems.")
process.exitCode = problems.length ? 1 : 0
