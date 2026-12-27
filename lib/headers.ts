// Security headers for every response. next.config.ts sends these, proxy.ts
// adds each page's nonce to the policy, and the Posture app explains them, from
// this one list, so the page cannot drift from what the server actually sends.
import { analyticsToken } from "./analytics"
import { SITE_URL } from "./site"

export interface CspDirective {
  name: string
  value: string
  why: string
}

/** What the Posture app and the terminal show in place of a real nonce. */
export const NONCE_EXAMPLE = "new-for-every-page"

/** Without a nonce no inline script runs at all, which is right for everything that is not a page. */
export function csp(dev: boolean, nonce?: string, analytics = Boolean(analyticsToken())): CspDirective[] {
  return [
    { name: "default-src", value: "'self'", why: "Anything not listed below may only come from this site." },
    {
      name: "script-src",
      value: `'self'${nonce ? ` 'nonce-${nonce}'` : ""}${dev ? " 'unsafe-eval'" : ""}${analytics ? " https://static.cloudflareinsights.com" : ""}`,
      why: `Scripts come from this site${analytics ? ", plus Cloudflare's visit counter" : ""}. An inline script only runs if it carries the nonce, a random value made for each page view, so injected code does not run.`,
    },
    { name: "style-src", value: `'self'${dev ? " 'unsafe-inline'" : ""}`, why: "Styles come from this site's own files. Inline styles are blocked, so injected ones cannot change how a page looks." },
    { name: "font-src", value: "'self'", why: "Fonts are served from this site, not from a font CDN." },
    { name: "img-src", value: "'self' data: https://avatars.githubusercontent.com", why: "Images come from this site, plus GitHub avatars on the Friends page." },
    {
      name: "connect-src",
      value: `'self'${dev ? " ws:" : ""} https://en.wikipedia.org${analytics ? " https://cloudflareinsights.com" : ""}`,
      why: `Page scripts only talk to this site, to Wikipedia when you search in the Browser app${analytics ? ", and to Cloudflare to count visits" : ""}. GitHub data is fetched on the server.`,
    },
    { name: "frame-src", value: "https://open.spotify.com", why: "The only page shown in a frame is Spotify's player, and only once the Music app is opened." },
    { name: "object-src", value: "'none'", why: "No plugins or embedded objects." },
    { name: "frame-ancestors", value: "'none'", why: "No other site may put this one in a frame." },
    { name: "base-uri", value: "'self'", why: "An injected base tag cannot point links elsewhere." },
    { name: "form-action", value: "'self'", why: "Forms can only submit to this site." },
    { name: "upgrade-insecure-requests", value: "", why: "Any http address is fetched over https." },
    { name: "report-to", value: "default", why: "Browsers report blocked content to this site." },
  ]
}

export interface Header {
  key: string
  value: string
  why: string
}

export const cspHeader = (dev: boolean, nonce?: string) => csp(dev, nonce).map((d) => `${d.name}${d.value ? ` ${d.value}` : ""}`).join("; ")

export function securityHeaders(dev: boolean, nonce?: string): Header[] {
  return [
    {
      key: "Content-Security-Policy",
      value: cspHeader(dev, nonce),
      why: "Limits where scripts, styles, images and connections may come from. Each directive is explained below.",
    },
    { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload", why: "Browsers only ever use https here, for a year, including subdomains." },
    { key: "X-Content-Type-Options", value: "nosniff", why: "Files are treated as the type the server says, never guessed." },
    { key: "X-Frame-Options", value: "DENY", why: "Older browsers get the same no framing rule as frame-ancestors." },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin", why: "Other sites see only the domain you came from, never the full address." },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()", why: "The site cannot ask for camera, microphone, location, payment or USB access." },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin", why: "Pages opened from other sites cannot reach into this one." },
    { key: "Cross-Origin-Resource-Policy", value: dev ? "cross-origin" : "same-origin", why: "Other sites cannot embed this site's files." },
    { key: "Reporting-Endpoints", value: `default="${SITE_URL}/api/csp-report"`, why: "Where browsers send reports of blocked content." },
  ]
}
