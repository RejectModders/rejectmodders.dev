// The channel the Videos app lists. The uploads themselves are read from the
// channel's public feed on the server, see lib/youtube.server.ts.
const channelId = "UCnb-vOwM4xH-zu40bGx4Jhw"

export const youtube = {
  handle: "@RejectModders",
  since: "May 2020",
  href: `https://www.youtube.com/channel/${channelId}`,
  feed: `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`,
}
