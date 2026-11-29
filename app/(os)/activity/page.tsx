import { connection } from "next/server"
import { Ext, Header } from "@/components/content"
import { profile } from "@/content/profile"
import { recentActivity } from "@/lib/github.server"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"

export const metadata = pageMetadata("/activity")

const when = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

export default async function Activity() {
  // Rendered per request: prerendering it at build time stalled the build.
  // The GitHub response itself is cached for an hour.
  await connection()
  const items = await recentActivity()
  return (
    <AppWindow href="/activity">
      <article className="doc">
        <Header kicker="activity.log" title="Activity" lede="Recent public activity on GitHub. Refreshed every hour." />
        {items && items.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th scope="col">When</th><th scope="col">Repository</th><th scope="col">What</th></tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td style={{ whiteSpace: "nowrap" }}><time dateTime={i.at}>{when(i.at)}</time></td>
                    <td className="code">{i.repo}</td>
                    <td><Ext href={i.href}>{i.text}</Ext></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="panel">
            Activity is unavailable right now. <Ext href={profile.links.github}>See it on GitHub</Ext> instead.
          </p>
        )}
      </article>
    </AppWindow>
  )
}
