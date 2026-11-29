// Best results per game, kept only in this browser.
import { load, save, STORAGE } from "./storage"

export function readBest(game: string): number | null {
  const all = load(STORAGE.scores) as Record<string, unknown> | null
  const value = all?.[game]
  return typeof value === "number" ? value : null
}

/** Records a result and says whether it beat what was there. */
export function submitScore(game: string, value: number, lowerWins = false): boolean {
  const best = readBest(game)
  if (best !== null && (lowerWins ? value >= best : value <= best)) return false
  save(STORAGE.scores, { ...(load(STORAGE.scores) as object | null), [game]: value })
  return true
}
