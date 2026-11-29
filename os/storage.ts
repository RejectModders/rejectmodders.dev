// Browser storage keys. The version segment lets a later release drop old
// state instead of misreading it.
export const STORAGE = {
  theme: "rejectos:v1:theme",
  motion: "rejectos:v1:motion",
  wallpaper: "rejectos:v1:wallpaper",
  booted: "rejectos:v1:booted",
  bootLog: "rejectos:v1:bootlog",
  layout: "rejectos:v1:layout",
} as const
