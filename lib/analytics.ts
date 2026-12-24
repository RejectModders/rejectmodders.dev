// Optional Cloudflare Web Analytics, off unless the running site has
// CF_ANALYTICS_TOKEN. The token ships in every page, so it is not a secret.
export function analyticsToken(value = process.env.CF_ANALYTICS_TOKEN): string | undefined {
  return value && /^[a-f0-9]{32}$/i.test(value) ? value : undefined
}

export const BEACON_SRC = "https://static.cloudflareinsights.com/beacon.min.js"
