// The open windows seen as processes, for ps, top and the Task Manager.
// Everything here is measured from this page, nothing from the visitor's
// computer.
import { PREFIX } from "./storage"
import type { Process } from "./term/types"
import { getState, wm } from "./wm/store"

export function processes(): Process[] {
  const { wins, stack } = getState()
  return wins.map((w) => ({
    pid: w.pid,
    name: w.name,
    href: w.href,
    state: w.min ? "min" : w.href === stack.at(-1) ? "front" : "open",
    seconds: (Date.now() - w.since) / 1000,
    nodes: document.querySelector(`[data-win="${CSS.escape(w.href)}"]`)?.getElementsByTagName("*").length ?? 0,
  }))
}

/** Closes the window with this process number. False when there is none. */
export function kill(pid: number) {
  const found = getState().wins.find((w) => w.pid === pid)
  if (found) wm.close(found.href)
  return Boolean(found)
}

/** Bytes RejectOS keeps in this browser. */
export function storedBytes() {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIX))
      .reduce((sum, k) => sum + k.length + (localStorage.getItem(k)?.length ?? 0), 0)
  } catch {
    return 0
  }
}

export const kilobytes = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
