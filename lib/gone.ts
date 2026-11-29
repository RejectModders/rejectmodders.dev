// Pages that were removed for good answer 410 so search engines drop them.
export function gone() {
  return new Response("Gone", { status: 410, headers: { "Content-Type": "text/plain; charset=utf-8" } })
}
