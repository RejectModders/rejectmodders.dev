import { expect, test } from "@playwright/test"
import { describe as line } from "../../lib/github"
import { plural } from "../../lib/plural"
import { parseFeed } from "../../lib/youtube"
import { evaluate, format } from "../../os/calc"
import { drawingName } from "../../os/pictures"

const entry = (id: string, title: string, published = "2024-12-27T14:16:56+00:00") =>
  `<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>${published}</published></entry>`

test("the video feed gives plain text and links built from checked ids", () => {
  const xml = `<feed><title>Channel</title>${entry("uauos4Vhh4A", "Kai &amp; me &#39;live&#x27; &lt;b&gt; &#99999999; &nbsp;")}${entry('"><script>', "bad id")}${entry("abcdefghijk", "no date", "soon")}</feed>`
  expect(parseFeed(xml)).toEqual([
    { id: "uauos4Vhh4A", title: "Kai & me 'live' <b> &#99999999; &nbsp;", href: "https://www.youtube.com/watch?v=uauos4Vhh4A", at: "2024-12-27T14:16:56+00:00" },
  ])
  expect(parseFeed("<html>not a feed</html>")).toEqual([])
})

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
