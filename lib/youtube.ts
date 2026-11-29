// Reads the few fields the Videos app shows out of a YouTube channel feed.
// The result is plain text, and every link is built here from a checked id.

export interface Video {
  id: string
  title: string
  href: string
  at: string
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }

const decode = (text: string) =>
  text.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(amp|lt|gt|quot|apos));/gi, (all, hex, dec, name) => {
    if (name) return NAMED[name.toLowerCase()]
    const code = parseInt(hex ?? dec, hex ? 16 : 10)
    return code <= 0x10ffff ? String.fromCodePoint(code) : all
  })

export function parseFeed(xml: string): Video[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry]) => {
    const id = /<yt:videoId>([\w-]{11})<\/yt:videoId>/.exec(entry)?.[1]
    const title = /<title>([^<]+)<\/title>/.exec(entry)?.[1]
    const at = /<published>([^<]+)<\/published>/.exec(entry)?.[1]
    if (!id || !title || !at || Number.isNaN(Date.parse(at))) return []
    return [{ id, title: decode(title), href: `https://www.youtube.com/watch?v=${id}`, at }]
  })
}
