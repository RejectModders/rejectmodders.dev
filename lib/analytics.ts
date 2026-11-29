// Optional Cloudflare Web Analytics, off unless CF_ANALYTICS_TOKEN is set when
// the site is built. The token ships in every page, so it is not a secret.
export function analyticsToken(value = process.env.CF_ANALYTICS_TOKEN): string | undefined {
  return value && /^[a-f0-9]{32}$/i.test(value) ? value : undefined
}

export const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js"
