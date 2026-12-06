import { readBody, securityLog } from "@/lib/admin/guard"
import { logCap } from "@/lib/log-cap"

// Real CSP reports are a few hundred bytes. The body is cut off at this size
// and after a few seconds whatever it claims, anything else is dropped, and
// the answer is always the same so it tells a sender nothing.
const MAX_REPORT_BYTES = 8 * 1024
const field = (v: unknown) => (typeof v === "string" ? v.slice(0, 200) : "")
// Anyone may post a report, so only so many reach the log: a flood must not push sign in failures out of it.
const mayLog = logCap(20)

export async function POST(request: Request) {
  const bytes = await readBody(request, MAX_REPORT_BYTES, 5000).catch(() => null)
  if (bytes?.length) {
    try {
      // Either the old report-uri shape or the Reporting API list.
      const data = JSON.parse(new TextDecoder().decode(bytes))
      const r = Array.isArray(data) ? data[0]?.body : data?.["csp-report"]
      if (r && typeof r === "object" && mayLog()) {
        securityLog("csp.violation", {
          page: field(r.documentURL ?? r["document-uri"]),
          directive: field(r.effectiveDirective ?? r["effective-directive"] ?? r["violated-directive"]),
          blocked: field(r.blockedURL ?? r["blocked-uri"]),
        })
      }
    } catch {
      // Not a report.
    }
  }
  return new Response(null, { status: 204 })
}
