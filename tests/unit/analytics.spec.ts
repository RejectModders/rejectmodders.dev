import { expect, test } from "@playwright/test"
import { analyticsToken } from "../../lib/analytics"
import { csp } from "../../lib/headers"

test("only a well formed token turns analytics on", () => {
  expect(analyticsToken("0123456789abcdef0123456789abcdef")).toBe("0123456789abcdef0123456789abcdef")
  for (const bad of ["", "abc", "0123456789abcdef0123456789abcde<", "0123456789abcdef0123456789abcdef00"]) expect(analyticsToken(bad)).toBeUndefined()
})

test("the security policy allows Cloudflare only when analytics is on", () => {
  const policy = (on: boolean) => csp(false, "abc", on).map((d) => `${d.name} ${d.value}`).join("; ")
  expect(policy(false)).not.toContain("cloudflareinsights")
  expect(policy(true)).toContain("script-src 'self' 'nonce-abc' https://static.cloudflareinsights.com;")
  expect(policy(true)).toContain("https://en.wikipedia.org https://cloudflareinsights.com;")
})
