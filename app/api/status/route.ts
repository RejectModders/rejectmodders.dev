import { NextResponse } from "next/server"
import { OS_VERSION, SITE_NAME, SITE_URL } from "@/lib/site"

export const revalidate = 600

const BUILD_TIME = new Date().toISOString()

// Probes the one outside dependency the site has (GitHub's API), with a
// timeout so a slow upstream cannot hang this endpoint.
async function checkGithub(): Promise<"ok" | "degraded" | "down"> {
  try {
    const res = await fetch("https://api.github.com/zen", { signal: AbortSignal.timeout(2500), next: { revalidate: 600 } })
    return res.ok ? "ok" : "degraded"
  } catch {
    return "down"
  }
}

export async function GET() {
  const github = await checkGithub()
  return NextResponse.json(
    {
      status: github === "down" ? "degraded" : "ok",
      owner: SITE_NAME,
      site: SITE_URL.replace("https://", ""),
      version: OS_VERSION,
      dependencies: { github },
      build_time: BUILD_TIME,
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200" } },
  )
}
