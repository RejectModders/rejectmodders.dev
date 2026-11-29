import { Ext } from "@/components/content"
import { siteSettings } from "@/lib/gallery/settings"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Player, StopMusic } from "@/os/apps/music"

export const metadata = pageMetadata("/music")

export default async function Music() {
  const { playlist } = await siteSettings()
  return (
    <AppWindow href="/music">
      <div className="app music">
        <header className="music-head">
          <span className="kicker">Playlist</span>
          <h1>{playlist.name}</h1>
        </header>
        <Player src={playlist.embed} title={`Spotify player: ${playlist.name}`} />
        <div className="music-foot">
          <p>
            Full songs need a Spotify sign in in this browser, otherwise you hear previews. Minimise to keep it playing.{" "}
            <Ext href={playlist.href}>Open in Spotify</Ext>
          </p>
          <StopMusic />
        </div>
      </div>
    </AppWindow>
  )
}
