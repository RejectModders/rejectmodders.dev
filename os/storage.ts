// Browser storage keys. The version segment lets a later release drop old
// state instead of misreading it.
export const STORAGE = {
  theme: "rejectos:v1:theme",
  motion: "rejectos:v1:motion",
  wallpaper: "rejectos:v1:wallpaper",
  /** Boot screen choice. */
  boot: "rejectos:v1:boot",
  /** Session storage: the boot screen has played in this tab. */
  booted: "rejectos:v1:booted",
  bootLog: "rejectos:v1:bootlog",
  layout: "rejectos:v1:layout",
  icons: "rejectos:v1:icons",
  terminal: "rejectos:v1:terminal",
  notes: "rejectos:v1:notes",
} as const
