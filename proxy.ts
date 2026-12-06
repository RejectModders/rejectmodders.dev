// The site has no server actions, and Next.js writes a stack trace to the log for every unknown
// action id it is sent. Anything that claims to be one gets a plain 404 before it gets that far.
import { NextResponse } from "next/server"

export function proxy() {
  return new NextResponse(null, { status: 404 })
}

export const config = { matcher: [{ source: "/:path*", has: [{ type: "header", key: "next-action" }] }] }
