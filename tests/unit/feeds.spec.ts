import { expect, test } from "@playwright/test"
import { describe as line } from "../../lib/github"
import { plural } from "../../lib/plural"
import { evaluate, format } from "../../os/calc"
import { drawingName } from "../../os/pictures"

test("activity names merged pull requests, links to them and says where a push went", () => {
  const event = (type: string, payload: Parameters<typeof line>[0]["payload"]) => line({ id: "1", type, repo: { name: "a/b" }, created_at: "2026-11-29T00:00:00Z", payload })
  // The shape GitHub sends today: no merged flag, title or page address.
  expect(event("PullRequestEvent", { action: "merged", pull_request: { number: 7 } })).toMatchObject({ text: "Merged pull request #7", href: "https://github.com/a/b/pull/7" })
  expect(event("PullRequestEvent", { action: "closed", pull_request: { number: 8 } })?.text).toBe("Closed pull request #8")
  expect(event("PullRequestEvent", { action: "labeled", pull_request: { number: 8 } })?.text).toBe("Updated pull request #8")
  expect(event("PushEvent", { ref: "refs/heads/fix/a#b" })).toMatchObject({ text: "Pushed to fix/a#b", href: "https://github.com/a/b/commits/fix/a%23b" })
})

test("the calculator carries on from very large and very small answers", () => {
  for (const sum of ["1÷10000000", "99999999999×99999999999"]) {
    const answer = format(evaluate(sum)!)
    expect(answer).toContain("e")
    expect(evaluate(`${answer}×2`), answer).toBe(Number(answer) * 2)
  }
  expect(evaluate("2e3")).toBeNull()
})

test("new drawings never reuse a name, and one of a thing is singular", () => {
  expect(drawingName([])).toBe("drawing-1.png")
  expect(drawingName([{ name: "drawing-2.png" }])).toBe("drawing-1.png")
  expect(drawingName([{ name: "drawing-1.png" }, { name: "drawing-2.png" }])).toBe("drawing-3.png")
  expect([plural(0, "item"), plural(1, "item"), plural(2, "directory", "directories")]).toEqual(["0 items", "1 item", "2 directories"])
})
