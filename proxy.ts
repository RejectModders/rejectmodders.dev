// The site has no server actions, and Next.js writes a stack trace to the log for every unknown
// action id it is sent. Next.js also treats a form upload to a page, or an empty next-action
// header, as a possible action. Pages answer those with a plain 404 before it gets that far.
// The admin and API routes are left out: the photo upload is a real form upload.
import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"

export function proxy(request: NextRequest) {
  const claimsAction = request.headers.has("next-action") || (request.headers.get("content-type") ?? "").startsWith("multipart/form-data")
  return request.method === "POST" && claimsAction ? new NextResponse(null, { status: 404 }) : NextResponse.next()
}

export const config = { matcher: "/((?!(?:admin|api|_next|media)(?:/|$)).*)" }
