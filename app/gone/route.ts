// Addresses that were removed for good are rewritten here (lib/moved.json) and
// answer 410, so search engines drop them.
export function GET() {
  return new Response("Gone", { status: 410, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" } })
}
