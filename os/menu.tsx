"use client"

// A small menu on the native Popover API: top layer, light dismiss and
// Escape come from the browser; arrow keys, Home and End are handled here.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type RefObject } from "react"

export interface MenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  checked?: boolean
  hint?: string
  separatorBefore?: boolean
}

export interface MenuProps {
  label: string
  items: MenuItem[]
  /** Viewport point to open at, usually under a button or the pointer. */
  at: { x: number; y: number }
  onClose: () => void
  /** Where focus goes back to when the menu closes without a choice. */
  returnFocus?: RefObject<HTMLElement | null>
}

export function Menu({ label, items, at, onClose, returnFocus }: MenuProps) {
  const ref = useRef<HTMLDivElement>(null)
  const chosen = useRef(false)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.showPopover()
    const { width, height } = el.getBoundingClientRect()
    el.style.left = `${Math.max(8, Math.min(at.x, window.innerWidth - width - 8))}px`
    el.style.top = `${Math.max(8, Math.min(at.y, window.innerHeight - height - 8))}px`
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus()
  }, [at.x, at.y])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onToggle = (e: Event) => {
      if ((e as ToggleEvent).newState !== "closed") return
      if (!chosen.current) returnFocus?.current?.focus()
      onClose()
    }
    el.addEventListener("toggle", onToggle)
    return () => el.removeEventListener("toggle", onToggle)
  }, [onClose, returnFocus])

  function onKeyDown(e: React.KeyboardEvent) {
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])]
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const go = (n: number) => buttons[(n + buttons.length) % buttons.length]?.focus()
    if (e.key === "ArrowDown") go(i + 1)
    else if (e.key === "ArrowUp") go(i - 1)
    else if (e.key === "Home") go(0)
    else if (e.key === "End") go(buttons.length - 1)
    else if (e.key === "Tab") ref.current?.hidePopover()
    else return
    e.preventDefault()
  }

  function choose(item: MenuItem) {
    chosen.current = true
    ref.current?.hidePopover()
    item.onSelect()
  }

  return (
    <div ref={ref} popover="auto" role="menu" aria-label={label} className="menu" onKeyDown={onKeyDown}>
      {items.map((item) => (
        <div key={item.label} role="none" className={item.separatorBefore ? "menu-sep" : undefined}>
          <button
            type="button"
            role={item.checked === undefined ? "menuitem" : "menuitemradio"}
            aria-checked={item.checked}
            disabled={item.disabled}
            tabIndex={-1}
            onClick={() => choose(item)}
          >
            <span className="menu-check" aria-hidden="true">{item.checked ? ">" : ""}</span>
            <span>{item.label}</span>
            {item.hint && <kbd>{item.hint}</kbd>}
          </button>
        </div>
      ))}
    </div>
  )
}

/**
 * Right click menus. Returns the menu to render and a function for
 * onContextMenu, which also serves Shift+F10 and the menu key.
 */
export function useContextMenu(label: string) {
  const [state, setState] = useState<{ x: number; y: number; items: MenuItem[]; } | null>(null)
  const from = useRef<HTMLElement | null>(null)
  const close = useCallback(() => setState(null), [])
  const open = useCallback((e: MouseEvent, items: MenuItem[]) => {
    e.preventDefault()
    e.stopPropagation()
    const target = e.currentTarget as HTMLElement
    from.current = target
    // A menu opened from the keyboard has no pointer, so it drops from the item.
    const box = target.getBoundingClientRect()
    const at = e.clientX || e.clientY ? { x: e.clientX, y: e.clientY } : { x: box.left, y: box.bottom }
    const show = () => setState({ ...at, items })
    // macOS, Linux and Firefox can ask for the menu while the button is still
    // down. Letting go would then count as a click outside and close it at once.
    if (!e.buttons) return show()
    const released = () => {
      window.removeEventListener("pointerup", released)
      window.removeEventListener("pointercancel", released)
      setTimeout(show)
    }
    window.addEventListener("pointerup", released)
    window.addEventListener("pointercancel", released)
  }, [])
  const menu = state && <Menu label={label} items={state.items} at={state} onClose={close} returnFocus={from} />
  return [menu, open] as const
}
