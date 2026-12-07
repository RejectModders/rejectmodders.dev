import type { NextConfig } from "next"
import { securityHeaders } from "./lib/headers"
// Every address an earlier version of the site served and this one does not:
// "moved" ones redirect for good, "gone" ones answer 410 through app/gone.
import addresses from "./lib/moved.json"

const dev = process.env.NODE_ENV !== "production"

const nextConfig: NextConfig = {
  // No page uses next/image, so the optimizer endpoint stays off.
  images: { unoptimized: true },
  poweredByHeader: false,
  // The build checks the site only: the tests need the development packages, which the server does not install.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  devIndicators: false,
  // The preview tunnels used during development.
  allowedDevOrigins: ["sandbox.rejectmodders.dev", "sandbox.vulnradar.dev"],
  // With the saved cache, a restarted `next dev` can reload the page forever
  // ("HMR hash mismatch" on 16.4.6). Start each run clean instead.
  experimental: { turbopackFileSystemCacheForDev: false },
  async redirects() {
    return addresses.moved.map(([source, destination]) => ({ source, destination, permanent: true }))
  },
  async rewrites() {
    return { beforeFiles: addresses.gone.map((source) => ({ source, destination: "/gone" })), afterFiles: [], fallback: [] }
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders(dev).map(({ key, value }) => ({ key, value })) },
      // The admin area stays out of search results even if a link leaks.
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      {
        source: "/api/(.*)",
        headers: [
          { key: "Access-Control-Allow-Origin", value: dev ? "*" : "https://rejectmodders.dev" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type" },
        ],
      },
    ]
  },
}

export default nextConfig
