// Every page view gets its own security policy with a new nonce. Next.js reads it from the request's
// policy header and puts it on its own scripts; app/layout.tsx puts it on the theme script.
//
// The site has no server actions, and Next.js writes a stack trace to the log for every unknown
// action id it is sent. Next.js also treats a form upload to a page, or an empty next-action
// header, as a possible action. Pages answer those with a plain 404 before it gets that far.
//
// Left out are the addresses that never answer with a page, above all the photo upload, which is a
// real form upload. They are named one by one: an unknown address beside them (/admin/typo) opens
// the 404 page, and that needs a nonce like any other.
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { cspHeader } from "./lib/headers"

export function proxy(request: NextRequest) {
  const claimsAction = request.headers.has("next-action") || (request.headers.get("content-type") ?? "").startsWith("multipart/form-data")
  if (request.method === "POST" && claimsAction) return new NextResponse(null, { status: 404 })
  const nonce = crypto.randomUUID()
  const policy = cspHeader(process.env.NODE_ENV !== "production", nonce)
  // Set, not added to, so a visitor's own headers cannot choose the nonce.
  const headers = new Headers(request.headers)
  headers.set("x-nonce", nonce)
  headers.set("content-security-policy", policy)
  const response = NextResponse.next({ request: { headers } })
  response.headers.set("Content-Security-Policy", policy)
  return response
}

export const config = { matcher: "/((?!(?:admin/(?:backup|gallery|posts|session|settings|update|upload)|api/(?:csp-report|status)|media/[^/]+|_next/static/.+)$).*)" }
