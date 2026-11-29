// Every visitor preference and the values it may take, the default first. Kept
// free of browser code so the head script can be built from it on the server.
export const OPTIONS = {
  theme: ["system", "light", "dark"],
  accent: ["signal", "amber", "green", "blue", "violet", "pink"],
  /** "arcade" is found, not offered: Settings shows it once it is unlocked. */
  wallpaper: ["signal", "plain", "blueprint", "dusk", "weave", "picture", "arcade"],
  icons: ["medium", "small", "large"],
  text: ["normal", "large", "larger"],
  desktop: ["on", "off"],
  open: ["double", "single"],
  previews: ["on", "off"],
  restore: ["on", "off"],
  motion: ["system", "reduce"],
  boot: ["session", "always", "off"],
  bootLog: ["on", "off"],
  sound: ["on", "off"],
  /** Notices that pop up over the desktop. Off is Do not disturb. */
  toasts: ["on", "off"],
  volume: ["40", "0", "10", "20", "30", "50", "60", "70", "80", "90", "100"],
  clock: ["system", "12", "24"],
  seconds: ["off", "on"],
  date: ["off", "on"],
  /** Minutes without input before the screensaver. */
  saver: ["10", "off", "1", "5", "30"],
} as const

export type Prefs = { [K in keyof typeof OPTIONS]: (typeof OPTIONS)[K][number] }

/** Preferences the style sheet reads from <html>. */
export const ATTRIBUTES = ["motion", "wallpaper", "accent", "icons", "text", "desktop"] as const
