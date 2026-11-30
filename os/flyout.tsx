"use client"

// A small panel above a taskbar button (below it, from a bar at the top), on the native Popover API: top layer,
// light dismiss and Escape come from the browser.
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"

interface Props {
  label: string
  /** The button it belongs to. */
  anchor: HTMLElement
  onClose: () => void
  children: ReactNode
}

function Flyout({ label, anchor, onClose, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.showPopover()
    const place = () => {
      const button = anchor.getBoundingClientRect()
      const { width, height } = el.getBoundingClientRect()
      el.style.left = `${Math.max(8, Math.min(button.left + button.width / 2 - width / 2, window.innerWidth - width - 8))}px`
      const above = button.top - height - 8
      el.style.top = `${above >= 8 || button.top > window.innerHeight / 2 ? Math.max(8, above) : button.bottom + 8}px`
    }
    place()
    // Content that arrives later, such as the calendar, changes the height.
    const watch = new ResizeObserver(place)
    watch.observe(el)
    el.querySelector<HTMLElement>("[data-play], button, input, a[href]")?.focus({ preventScroll: true })
    return () => watch.disconnect()
  }, [anchor])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onToggle = (e: Event) => {
      if ((e as ToggleEvent).newState !== "closed") return
      // Safari does not focus a clicked button: it leaves focus on whatever
      // holds the panel, which counts as nowhere too.
      const now = document.activeElement
      if (!now || el.contains(now) || now.contains(el)) anchor.focus()
      onClose()
    }
    el.addEventListener("toggle", onToggle)
    return () => el.removeEventListener("toggle", onToggle)
  }, [anchor, onClose])

  return (
    <div ref={ref} popover="auto" role="dialog" aria-label={label} className="flyout">
      {children}
    </div>
  )
}

/**
 * One panel at a time: `toggle(name)` goes on the button, `render` draws the
 * open one.
 */
export function useFlyout() {
  const [open, setOpen] = useState<{ name: string; anchor: HTMLElement } | null>(null)
  const close = () => setOpen(null)
  return {
    open: open?.name ?? null,
    close,
    toggle: (name: string) => (e: MouseEvent<HTMLElement>) => {
      const anchor = e.currentTarget
      setOpen((now) => (now?.name === name ? null : { name, anchor }))
    },
    render: (panels: Record<string, [label: string, content: ReactNode]>) =>
      open && panels[open.name] ? (
        <Flyout key={open.name} label={panels[open.name][0]} anchor={open.anchor} onClose={close}>
          {panels[open.name][1]}
        </Flyout>
      ) : null,
  }
}
