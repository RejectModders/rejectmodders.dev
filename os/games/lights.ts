import { neighbours, shuffle, type Rand } from "./grid"

export const LIGHTS = 5

/** Switches one lamp and the four beside it. */
export function press(lamps: boolean[], at: number) {
  const flip = new Set([at, ...neighbours(LIGHTS, LIGHTS, at)])
  return lamps.map((on, i) => (flip.has(i) ? !on : on))
}

export const dark = (lamps: boolean[]) => lamps.every((on) => !on)

/**
 * A board made by pressing lamps on a dark one, so pressing the same lamps
 * again always clears it. Later levels press more of them.
 */
export function newLights(level: number, rand: Rand = Math.random): boolean[] {
  const presses = Math.min(15, level + 2)
  for (;;) {
    const lamps = shuffle(Array.from({ length: LIGHTS * LIGHTS }, (_, i) => i), rand)
      .slice(0, presses)
      .reduce(press, Array<boolean>(LIGHTS * LIGHTS).fill(false))
    if (!dark(lamps)) return lamps
  }
}
