"use client"

import dynamic from "next/dynamic"
import { usePathname, useRouter } from "next/navigation"
import { Activity, Fragment, useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react"
import { watchSecretKeys } from "../eggs"
import { useContextMenu, type MenuItem } from "../menu"
import { notify } from "../notify"
import { wallpaperImage } from "../pictures"
import { apply, getPrefs, setPrefs, usePrefs } from "../prefs"
import { openSettings } from "../settings-section"
import { load, save, STORAGE } from "../storage"
import { getState, paneOf, restoreLayout, saveLayout, subscribe, useOs, wm, type Layout } from "../wm/store"
import { Divider } from "../wm/divider"
import { WindowFrame } from "../wm/window-frame"
import { HomeBar } from "./home-bar"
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

// Which shell shows is decided by media queries in the style sheet alone
// (globals.css); script reads the answer there, so the two cannot disagree.
const shellNow = () => (getComputedStyle(document.documentElement).getPropertyValue("--shell").trim() || "desktop") as Layout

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
  const touch = useOs((s) => s.layout !== "desktop")
  // The left window of a split in front, which the divider follows.
  const left = useOs((s) => (s.layout === "tablet" && s.split && paneOf(s, s.split[0]) ? s.split[0] : null))
  const ratio = useOs((s) => s.ratio)
  const launcher = usePart(loadLauncher, useOs((s) => s.launcher))
  const shortcuts = useEver(useOs((s) => s.shortcuts))
  const idle = useIdle()
  const { wallpaper: paper } = usePrefs()
  const picture = wallpaperImage.use()
  const [menu, openMenu] = useContextMenu("Desktop")
  const desktop = useRef<HTMLDivElement>(null)
  useSelection(desktop, { items: ICONS, ignore: ".win, .status, .dock, .homebar, .go-home, .divider, .menu, .flyout, .toast, dialog", move: moveIcons })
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
    // Only the desktop lets icons be moved. Measuring them elsewhere would cost a phone a layout for each one.
    const place = () => getState().layout === "desktop" && placeIcons()
    place()
    window.addEventListener("resize", place)
    return () => window.removeEventListener("resize", place)
  }, [])

  useLayoutEffect(() => {
    wm.setRouter(router)
  }, [router])

  // Go live: from here on the Shell draws every window.
  useLayoutEffect(() => {
    const update = () => {
      wm.setLayout(shellNow())
      wm.fit()
    }
    // Read before the preferences touch the page, while the styles need no new pass.
    update()
    apply(getPrefs())
    // Resizing and turning the screen resize the page; a mouse arriving or leaving does not.
    const pointer = matchMedia("(pointer: coarse)")
    window.addEventListener("resize", update)
    pointer.addEventListener("change", update)
    wm.setReady()
    if (getPrefs().restore === "on") restoreLayout()
    return () => {
      window.removeEventListener("resize", update)
      pointer.removeEventListener("change", update)
    }
  }, [])

  useEffect(() => {
    // The router can report an address the window store has since written over; acting on it would reopen a closed window.
    if (normalise(pathname) === normalise(location.pathname)) wm.syncUrl(normalise(pathname))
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

  // A page's own title can arrive after the visitor has moved to another window.
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const { wins: all, stack: order } = getState()
      const front = all.find((w) => w.href === order.at(-1) && w.node && !w.min)
      // On the way to another address, the new title is the right one.
      if (front?.href !== location.pathname || document.title === front.docTitle) return
      document.title = front.docTitle
      // Its own change is not news.
      observer.takeRecords()
    })
    observer.observe(document.head, { childList: true, characterData: true, subtree: true })
    return () => observer.disconnect()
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
      wm.go(href)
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
        if (touch || target.closest(".win, .status, .dock, .menu, .flyout, .toast, dialog, a")) return
        openMenu(e, desktopItems(e, chosen))
      }}
    >
      {wallpaper}
      {/* A phone or tablet has this bar at the top, so there it also comes first in the page. Two keys on purpose:
          one element moving would make React move its neighbours instead, windows and all. */}
      {touch && <StatusLine key="top" />}
      <main
        id="main"
        className="win-layer"
        tabIndex={-1}
        style={left ? ({ "--split": ratio } as CSSProperties) : undefined}
      >
        {children}
        {/* The divider lives with the left app, so a change of sides never moves a window: a moved one loses
            its scroll position, and the music player starts again. */}
        {wins.map((w) => (
          <Fragment key={w.href}>
            {w.node && w.href !== held ? (
              <Activity mode={w.min ? "hidden" : "visible"}>
                <WindowFrame win={w} focused={w.href === top && !w.min} z={stack.indexOf(w.href) + 1}>
                  {w.node}
                </WindowFrame>
              </Activity>
            ) : null}
            {w.href === left ? <Divider /> : null}
          </Fragment>
        ))}
      </main>
      {icons}
      <HomeBar />
      {dock}
      {!touch && <StatusLine key="bottom" />}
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
