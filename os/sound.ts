// RejectOS's own beeps, synthesised in the browser. Nothing plays unless the
// visitor does something, and Settings or the tray can turn it off.
import { getPrefs } from "./prefs"

/** Frequency, length in seconds, delay in seconds. */
type Note = [number, number, number?]

const SOUNDS = {
  move: [[330, 0.04]],
  good: [[523, 0.07], [784, 0.09, 0.06]],
  bad: [[150, 0.22]],
  win: [[523, 0.09], [659, 0.09, 0.09], [784, 0.09, 0.18], [1047, 0.2, 0.27]],
  notify: [[880, 0.08], [660, 0.12, 0.08]],
} satisfies Record<string, Note[]>

export type Sound = keyof typeof SOUNDS

let context: AudioContext | null = null

export function tone(frequency: number, seconds: number, delay = 0) {
  const { sound, volume } = getPrefs()
  if (sound === "off" || volume === "0") return
  // Browsers keep audio shut until the visitor has clicked or typed, and
  // opening the audio device early stalls the page for a moment for nothing.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  try {
    context ??= new AudioContext()
    void context.resume()
    const start = context.currentTime + delay
    const wave = context.createOscillator()
    const gain = context.createGain()
    wave.type = "square"
    wave.frequency.value = frequency
    gain.gain.setValueAtTime((Number(volume) / 100) * 0.12, start)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds)
    wave.connect(gain).connect(context.destination)
    wave.start(start)
    wave.stop(start + seconds)
  } catch {
    // No audio device, or the browser said no. The OS works in silence.
  }
}

export const play = (name: Sound) => (SOUNDS[name] as Note[]).forEach(([f, s, d]) => tone(f, s, d))
