import { wm } from "../wm/store"

/** The power choices, the same in the taskbar menu and the start menu. */
export const powerItems = () => [
  { label: "Lock", onSelect: () => wm.setPower("locked") },
  { label: "Sleep", onSelect: () => wm.setPower("asleep") },
  { label: "Restart", onSelect: () => wm.setPower("restart"), separatorBefore: true },
  { label: "Shut down", onSelect: () => wm.setPower("off") },
]
