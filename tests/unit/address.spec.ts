import { expect, test } from "@playwright/test"
import { addressOf, parseAddress } from "../../os/apps/browser/address"

test("the address bar sorts pages, searches and other sites", () => {
  const cases: [string, ReturnType<typeof parseAddress>][] = [
    ["", { kind: "page", name: "home" }],
    ["resume", { kind: "page", name: "resume" }],
    ["rejectos://projects", { kind: "page", name: "projects" }],
    ["rejectos://nowhere", { kind: "page", name: "home" }],
    ["https://rejectmodders.dev/resume/", { kind: "page", name: "resume" }],
    ["rejectmodders.dev", { kind: "page", name: "home" }],
    ["/about", { kind: "app", href: "/about" }],
    ["vulnradar.dev", { kind: "external", url: "https://vulnradar.dev/" }],
    ["http://example.com/a?b=1", { kind: "external", url: "http://example.com/a?b=1" }],
    ["https://en.wikipedia.org/?curid=42", { kind: "article", id: 42 }],
    ["linux kernel", { kind: "search", query: "linux kernel" }],
    ["javascript:alert(1)", { kind: "search", query: "javascript:alert(1)" }],
    ["data:text/html,hi", { kind: "search", query: "data:text/html,hi" }],
    ["rejectos://search?q=100%", { kind: "search", query: "100%" }],
  ]
  for (const [typed, page] of cases) expect(parseAddress(typed), typed).toEqual(page)
})

test("what the bar shows leads back to the same page", () => {
  for (const typed of ["", "resume", "a & b?", "https://en.wikipedia.org/?curid=7", "wslatl.com"]) {
    const page = parseAddress(typed)
    expect(parseAddress(addressOf(page))).toEqual(page)
  }
})
