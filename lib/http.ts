// Small responses shared by route handlers.

/** A plain 404 that nothing keeps. */
export const textNotFound = (headers: Record<string, string> = {}) =>
  new Response("Not found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...headers } })
