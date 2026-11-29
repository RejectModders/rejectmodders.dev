"use client"

import { usePathname, useRouter } from "next/navigation"
import { Activity, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react"
import type { LauncherEntry } from "@/lib/registry"
import { Menu } from "../menu"
import { apply, getPrefs, setPrefs } from "../prefs"
import { getState, restoreLayout, saveLayout, subscribe, useOs, wm, type Layout } from "../wm/store"
import { WindowFrame } from "../wm/window-frame"
import { BootSequence } from "./boot-sequence"
import { ICONS, moveIcons, placeIcons, resetIcons } from "./icon-positions"
import { Launcher } from "./launcher"
import { isSelectClick, openItems, selectedIn, useSelection } from "./selection"
import { Shortcuts } from "./shortcuts"
import { StatusLine } from "./status-line"

const layoutFor = (w: number): Layout => (w < 768 ? "phone" : w < 1024 ? "tablet" : "desktop")

function normalise(pathname: string) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
}

interface ShellProps {
  children: ReactNode
  icons: ReactNode
  dock: ReactNode
  wallpaper: ReactNode
  index: LauncherEntry[]
  version: string
}

export function Shell({ children, icons, dock, wallpaper, index, version }: ShellProps) {
  const router = useRouter()
  const pathname = usePathname()
  const wins = useOs((s) => s.wins)
  const stack = useOs((s) => s.stack)
  const announce = useOs((s) => s.announce)
  const rebooting = useOs((s) => s.rebooting)
  const ready = useOs((s) => s.ready)
  const [desktopMenu, setDesktopMenu] = useState<{ x: number; y: number; chosen: HTMLElement[] } | null>(null)
  const desktop = useRef<HTMLDivElement>(null)
  useSelection(desktop, { items: ICONS, ignore: ".win, .status, .dock, .menu, dialog", move: moveIcons })

  useEffect(() => {
    placeIcons()
    window.addEventListener("resize", placeIcons)
    return () => window.removeEventListener("resize", placeIcons)
  }, [])

  useLayoutEffect(() => {
    wm.setRouter(router)
  }, [router])

  // Go live: from here on the Shell draws every window.
  useLayoutEffect(() => {
    apply(getPrefs())
    const media = matchMedia("(max-width: 767px)")
    const wide = matchMedia("(min-width: 1024px)")
    const update = () => wm.setLayout(layoutFor(window.innerWidth))
    update()
    media.addEventListener("change", update)
    wide.addEventListener("change", update)
    wm.setReady()
    restoreLayout()
    return () => {
      media.removeEventListener("change", update)
      wide.removeEventListener("change", update)
    }
  }, [])

  useEffect(() => {
    wm.syncUrl(normalise(pathname))
  }, [pathname])

  useEffect(() => {
    let timer = 0
    const unsubscribe = subscribe(() => {
      clearTimeout(timer)
      timer = window.setTimeout(saveLayout, 400)
    })
    // A reload or a closed tab must not lose the last change.
    window.addEventListener("pagehide", saveLayout)
    return () => {
      clearTimeout(timer)
      unsubscribe()
      window.removeEventListener("pagehide", saveLayout)
    }
  }, [])

  // A link to a window that is already open focuses it instead of loading again.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (isSelectClick(e)) return
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return
      // The Browser follows links to its own pages itself.
      if (a.closest("[data-own-links]")) return
      const url = new URL(a.href)
      if (url.origin !== location.origin || url.hash) return
      const href = normalise(url.pathname)
      const open = getState().wins.find((w) => w.href === href)
      if (!open?.node) return
      e.preventDefault()
      e.stopPropagation()
      wm.focus(href)
    }
    window.addEventListener("click", onClick, true)
    return () => window.removeEventListener("click", onClick, true)
  }, [])

  // Shortcuts. Nothing on single keys and never Ctrl+W.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault()
        wm.setLauncher(!getState().launcher)
        return
      }
      if (!e.altKey || !e.shiftKey || e.ctrlKey || e.metaKey) return
      const { stack: order, wins: all, layout } = getState()
      const top = all.find((w) => w.href === order.at(-1) && !w.min)
      const actions: Record<string, () => void> = {
        ArrowLeft: () => top && layout === "desktop" && wm.setMode(top.href, "left"),
        ArrowRight: () => top && layout === "desktop" && wm.setMode(top.href, "right"),
        ArrowUp: () => top && wm.setMode(top.href, "max"),
        ArrowDown: () => top && (top.mode === "normal" ? wm.minimise(top.href) : wm.setMode(top.href, top.mode)),
        KeyM: () => top && document.querySelector<HTMLButtonElement>(`[data-win="${CSS.escape(top.href)}"] [aria-haspopup="menu"]`)?.click(),
        KeyS: () => wm.setShortcuts(true),
      }
      const action = actions[e.key] ?? actions[e.code]
      if (!action) return
      e.preventDefault()
      action()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  const top = stack.at(-1)
  const themeItems = (["system", "light", "dark"] as const).map((t) => ({
    label: `Theme: ${t[0].toUpperCase()}${t.slice(1)}`,
    checked: getPrefs().theme === t,
    onSelect: () => setPrefs({ theme: t }),
  }))

  return (
    <div
      ref={desktop}
      className="os"
      tabIndex={-1}
      data-live={ready || undefined}
      inert={rebooting || undefined}
      onContextMenu={(e) => {
        if ((e.target as Element).closest(".win, .status, .dock, .menu, dialog, a")) return
        e.preventDefault()
        setDesktopMenu({ x: e.clientX, y: e.clientY, chosen: selectedIn(e.currentTarget, ICONS) })
      }}
    >
      {wallpaper}
      <main
        id="main"
        className="win-layer"
        tabIndex={-1}
      >
        {children}
        {wins.map((w) =>
          w.node ? (
            <Activity key={w.href} mode={w.min ? "hidden" : "visible"}>
              <WindowFrame win={w} focused={w.href === top && !w.min} z={stack.indexOf(w.href) + 1}>
                {w.node}
              </WindowFrame>
            </Activity>
          ) : null,
        )}
      </main>
      {icons}
      {dock}
      <StatusLine />
      <Launcher index={index} />
      <Shortcuts />
      <BootSequence version={version} />
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
      {desktopMenu && (
        <Menu
          label="Desktop"
          at={desktopMenu}
          onClose={() => setDesktopMenu(null)}
          items={[
            ...(desktopMenu.chosen.length
              ? [
                  { label: "Open selected", hint: "Enter", onSelect: () => openItems(desktopMenu.chosen) },
                  {
                    label: "Move selected here",
                    onSelect: () => {
                      // The first selected icon lands under the pointer; the rest keep their places around it.
                      const first = desktopMenu.chosen[0].getBoundingClientRect()
                      moveIcons(desktopMenu.chosen, desktopMenu.x - first.x - first.width / 2, desktopMenu.y - first.y - first.height / 2, true)
                    },
                  },
                ]
              : []),
            { label: "Search apps", hint: "Ctrl+K", onSelect: () => wm.setLauncher(true), separatorBefore: desktopMenu.chosen.length > 0 },
            ...themeItems.map((t, i) => ({ ...t, separatorBefore: i === 0 })),
            { label: "Reset icon positions", onSelect: resetIcons, separatorBefore: true },
            { label: "Settings", onSelect: () => wm.go("/settings") },
            { label: "Keyboard shortcuts", hint: "Alt+Shift+S", onSelect: () => wm.setShortcuts(true) },
          ]}
        />
      )}
    </div>
  )
}
