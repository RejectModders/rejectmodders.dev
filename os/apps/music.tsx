"use client"

import { useOs, wm } from "../wm/store"

/**
 * Spotify's official player. It exists only once the live shell draws the
 * Music window, so nothing is requested from Spotify before the app is
 * opened. It stays in that window, so it keeps playing while the window is
 * minimised or behind others, and stops when the window is closed.
 */
export function Player({ src, title }: { src: string; title: string }) {
  const ready = useOs((s) => s.ready)
  if (!ready) return <div className="player-frame" />
  return <iframe className="player-frame" src={src} title={title} allow="encrypted-media; clipboard-write; fullscreen; picture-in-picture" />
}

/** Phones have no tray, so the app has its own way to stop. */
export function StopMusic() {
  return (
    <button type="button" className="btn" onClick={() => wm.close("/music")}>
      Stop music
    </button>
  )
}
