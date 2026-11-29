import { profile } from "../../content/profile"
import { expect, live, test, win } from "./helpers"

test("search engines get the full name and only public facts", async ({ request }) => {
  const html = await (await request.get("/")).text()
  const graph: Record<string, unknown>[] = JSON.parse(/<script type="application\/ld\+json">(.+?)<\/script>/.exec(html)![1])["@graph"]
  const data = graph.find((node) => node["@type"] === "Person")!
  expect(data).toMatchObject({ name: "Liam Henry", alternateName: "RejectModders" })
  expect(data.sameAs).toContain("https://www.youtube.com/@RejectModders")
  expect(data).not.toHaveProperty("telephone")
  for (const path of ["/", "/about", "/contact", "/resume", "/hire", "/timeline"]) {
    const body = await (await request.get(path)).text()
    expect(body, path).not.toMatch(/\(\d{3}\)\s?\d{3}-\d{4}|@gmail\.com|MO \d{5}/)
  }
})

test("the resume is a document with the real history", async ({ page, errors, browserName }) => {
  void errors
  await page.goto("/resume")
  await live(page)
  const doc = win(page, "/resume").locator(".paper")
  await expect(doc.getByRole("heading", { level: 1 })).toHaveText("Liam Henry")
  for (const text of ["WSLATL LLC", "Walmart", "Ignited Hosting", "Moberly Area Community College", "Microsoft Office Specialist", profile.email]) {
    await expect(doc).toContainText(text)
  }

  // Printed, it is black on white and only the document, in either theme.
  await page.evaluate(() => (document.documentElement.dataset.theme = "dark"))
  await page.emulateMedia({ media: "print" })
  await expect(page.locator(".viewer-bar")).toBeHidden()
  await expect(page.locator(".status")).toBeHidden()
  const colours = await doc.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor])
  expect(colours).toEqual(["rgb(0, 0, 0)", "rgb(255, 255, 255)"])
  // Only Chromium can count printed sheets.
  if (browserName !== "chromium") return
  const pdf = await page.pdf({ format: "Letter", margin: { top: "0.5in", bottom: "0.5in", left: "0.6in", right: "0.6in" } })
  expect(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length, "printed sheets").toBe(2)
})

test("Amanda has her own card, and is-it.pink is a link with its story", async ({ page, request, errors }) => {
  void errors
  await page.goto("/friends")
  await live(page)
  const card = page.getByRole("region", { name: "Amanda" })
  await expect(card.getByRole("link", { name: /littlerahbit\.com/ })).toHaveAttribute("href", "https://littlerahbit.com")

  await page.goto("/contact")
  await live(page)
  await expect(page.getByRole("link", { name: /^is-it\.pink/ })).toHaveAttribute("href", "https://is-it.pink")
  await expect(win(page, "/contact")).toContainText("then retired it")
  await expect(page.getByRole("link", { name: /^YouTube/ })).toHaveAttribute("href", "https://www.youtube.com/@RejectModders")
  expect((await request.get("/projects/is-it-pink")).status()).toBe(404)
})
