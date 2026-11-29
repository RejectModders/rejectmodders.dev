import { connection } from "next/server"
import { Ext, Header } from "@/components/content"
import { youtube } from "@/content/youtube"
import { shortDate } from "@/lib/dates"
import { pageMetadata } from "@/lib/seo"
import { latestVideos } from "@/lib/youtube.server"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/videos")

export default async function Videos() {
  // Rendered per request like Activity; the feed itself is cached for an hour.
  await connection()
  const videos = await latestVideos()
  return (
    <AppWindow href="/videos">
      <article className="doc">
        <Header kicker="videos.m3u" title="Videos" lede={`My latest uploads. I have been on YouTube as ${youtube.handle} since ${youtube.since}.`} />
        {videos && videos.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th scope="col">Uploaded</th><th scope="col">Video</th></tr>
              </thead>
              <tbody>
                {videos.map((v) => (
                  <tr key={v.id}>
                    <td style={{ whiteSpace: "nowrap" }}><time dateTime={v.at}>{shortDate(v.at)}</time></td>
                    <td><Ext href={v.href}>{v.title}</Ext></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="panel">The list of videos is unavailable right now.</p>
        )}
        <p style={{ marginTop: 16 }}>
          <Ext href={youtube.href} className="btn">Open the channel</Ext>
        </p>
      </article>
    </AppWindow>
  )
}
