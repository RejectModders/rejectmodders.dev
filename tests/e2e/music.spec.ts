import type { Page } from "@playwright/test"
import { playlist } from "../../content/music"
import { expect, live, openIcon, test, win } from "./helpers"

/** Stands in for Spotify so no test ever leaves this machine. */
async function stub(page: Page) {
  const requests: string[] = []
  await page.route("https://open.spotify.com/**", (route) => {
    requests.push(route.request().url())
    return route.fulfill({ contentType: "text/html", body: "<!doctype html><title>player</title><p>player</p>" })
  })
  return requests
}

test("nothing is asked of Spotify until Music opens, and it survives minimising", async ({ page, errors }) => {
  void errors
  const requests = await stub(page)
  await page.goto("/")
  await live(page)
  await expect(page.locator("iframe")).toHaveCount(0)
  expect(requests).toEqual([])

  await openIcon(page, "Music")
  const frame = page.locator("iframe.player-frame")
  await expect(frame).toHaveAttribute("src", playlist.embed)
  await expect(page.frameLocator("iframe.player-frame").getByText("player")).toBeVisible()
  await frame.evaluate((el) => (el.dataset.same = "yes"))

  await page.getByRole("button", { name: "Minimise Music" }).click()
  await expect(win(page, "/music")).toBeHidden()
  await openIcon(page, "About")
  await expect(frame).toHaveAttribute("data-same", "yes")

  const tray = page.getByRole("button", { name: "Music player is on" })
  await tray.click()
  await page.getByRole("menuitem", { name: "Show player" }).click()
  await expect(win(page, "/music")).toBeVisible()
  await expect(frame).toHaveAttribute("data-same", "yes")
  expect(requests).toEqual([playlist.embed])

  await tray.click()
  await page.getByRole("menuitem", { name: "Stop music and close" }).click()
  await expect(frame).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Open Music" })).toBeVisible()
})

test("the policy allows only Spotify in a frame", async ({ request }) => {
  const csp = (await request.get("/music")).headers()["content-security-policy"]
  expect(csp).toContain("frame-src https://open.spotify.com;")
  expect(await (await request.get("/music")).text()).not.toContain("<iframe")
})
