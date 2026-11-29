"use client"

import dynamic from "next/dynamic"
import { usePathname, useRouter } from "next/navigation"
import { Activity, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react"
import { watchSecretKeys } from "../eggs"
import { useContextMenu, type MenuItem } from "../menu"
import { notify } from "../notify"
import { wallpaperImage } from "../pictures"
import { apply, getPrefs, setPrefs, usePrefs } from "../prefs"
import { openSettings } from "../settings-section"
import { load, save, STORAGE } from "../storage"
import { getState, restoreLayout, saveLayout, subscribe, useOs, wm, type Layout } from "../wm/store"
import { WindowFrame } from "../wm/window-frame"
import { ICONS, moveIcons, placeIcons, resetIcons } from "./icon-positions"
import { useScreensaver } from "./idle"
import { linkItems } from "./link-items"
import { powerItems } from "./power-items"
import { isSelectClick, openItems, selectedIn, useSelection } from "./selection"
import { StatusLine } from "./status-line"
import { useEver, useIdle, usePart } from "./later"

// None of this is needed for the first screen, so each part is fetched when it
// is wanted: the power screens when the machine locks, sleeps or shuts down,
// the boot log on a restart, the search and shortcut sheets the first time
// they open, and the notices once the page has gone quiet.
const PowerScreens = dynamic(() => import("./power-screens"), { ssr: false })
const BootSequence = dynamic(() => import("./boot-sequence").then((m) => m.BootSequence), { ssr: false })
// The search takes typing at once, so it is loaded by hand (see usePart).
const loadLauncher = () => import("./launcher")
const Shortcuts = dynamic(() => import("./shortcuts").then((m) => m.Shortcuts), { ssr: false })
const Toasts = dynamic(() => import("./toasts").then((m) => m.Toasts), { ssr: false })

const layoutFor = (w: number): Layout => (w < 768 ? "phone" : w < 1024 ? "tablet" : "desktop")

function normalise(pathname: string) {
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname
}

interface ShellProps {
  children: ReactNode
  icons: ReactNode
  dock: ReactNode
  wallpaper: ReactNode
  version: string
}

export function Shell({ children, icons, dock, wallpaper, version }: ShellProps) {
  const router = useRouter()
  const pathname = usePathname()
  const wins = useOs((s) => s.wins)
  const stack = useOs((s) => s.stack)
  const announce = useOs((s) => s.announce)
  const power = useOs((s) => s.power)
  const ready = useOs((s) => s.ready)
  const held = useOs((s) => s.held)
  const launcher = usePart(loadLauncher, useOs((s) => s.launcher))
  const shortcuts = useEver(useOs((s) => s.shortcuts))
  const idle = useIdle()
  const { wallpaper: paper } = usePrefs()
  const picture = wallpaperImage.use()
  const [menu, openMenu] = useContextMenu("Desktop")
  const desktop = useRef<HTMLDivElement>(null)
  useSelection(desktop, { items: ICONS, ignore: ".win, .status, .dock, .menu, .flyout, .toast, dialog", move: moveIcons })
  useScreensaver()
  useEffect(watchSecretKeys, [])

  // Says hello once, after the boot screen has gone.
  useEffect(() => {
    if (load(STORAGE.welcomed)) return
    const id = setTimeout(() => {
      save(STORAGE.welcomed, true)
      notify("Welcome to RejectOS", "Open an icon, or press Ctrl+K to find anything.")
    }, 2200)
    return () => clearTimeout(id)
  }, [])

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
    if (getPrefs().restore === "on") restoreLayout()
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

  function desktopItems(e: React.MouseEvent, chosen: HTMLElement[]): MenuItem[] {
    const { x, y } = { x: e.clientX, y: e.clientY }
    return [
      ...(chosen.length
        ? [
            { label: "Open selected", hint: "Enter", onSelect: () => openItems(chosen) },
            {
              label: "Move selected here",
              onSelect: () => {
                // The first selected icon lands under the pointer; the rest keep their places around it.
                const first = chosen[0].getBoundingClientRect()
                moveIcons(chosen, x - first.x - first.width / 2, y - first.y - first.height / 2, true)
              },
            },
          ]
        : []),
      { label: "Search apps", hint: "Ctrl+K", onSelect: () => wm.setLauncher(true), separatorBefore: chosen.length > 0 },
      { label: "New note", onSelect: () => wm.go("/notes") },
      { label: "Show desktop", disabled: !getState().wins.length, onSelect: () => wm.minimiseAll() },
      ...(["system", "light", "dark"] as const).map((t, i) => ({
        label: `Theme: ${t[0].toUpperCase()}${t.slice(1)}`,
        checked: getPrefs().theme === t,
        onSelect: () => setPrefs({ theme: t }),
        separatorBefore: i === 0,
      })),
      { label: "Change wallpaper", onSelect: () => openSettings("appearance"), separatorBefore: true },
      { label: "Reset icon positions", onSelect: resetIcons },
      { label: "Settings", onSelect: () => wm.go("/settings") },
      { label: "Keyboard shortcuts", hint: "Alt+Shift+S", onSelect: () => wm.setShortcuts(true) },
      { ...powerItems()[0], separatorBefore: true },
    ]
  }

  return (
    <div
      ref={desktop}
      className="os"
      tabIndex={-1}
      data-live={ready || undefined}
      style={paper === "picture" && picture ? ({ "--wall": `url(${picture})` } as CSSProperties) : undefined}
      onContextMenu={(e) => {
        const target = e.target as Element
        const icon = target.closest<HTMLAnchorElement>(".icons a, .dock a")
        const chosen = selectedIn(e.currentTarget, ICONS)
        if (icon) {
          const item = icon.closest("li")!
          // A right click on one of several selected icons acts on them all.
          return openMenu(e, chosen.length > 1 && chosen.includes(item) ? desktopItems(e, chosen) : linkItems(icon))
        }
        if (target.closest(".win, .status, .dock, .menu, .flyout, .toast, dialog, a")) return
        openMenu(e, desktopItems(e, chosen))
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
          w.node && w.href !== held ? (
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
      {launcher && <launcher.Launcher />}
      {shortcuts && <Shortcuts />}
      {idle && <Toasts />}
      {power === "restart" && <BootSequence version={version} />}
      {power !== "on" && <PowerScreens />}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announce}
      </div>
      {menu}
    </div>
  )
}
