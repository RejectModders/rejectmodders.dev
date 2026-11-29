"use client"

// A tab strip with the usual keyboard: arrows move between tabs, which show
// their panel as they are chosen. Used by Clock and Settings.
import { useId, type KeyboardEvent, type ReactNode } from "react"

export function Tabs<T extends string>({ label, tabs, active, onChange, children, className }: {
  label: string
  tabs: readonly (readonly [T, string])[]
  active: T
  onChange: (tab: T) => void
  children: ReactNode
  className?: string
}) {
  const id = useId()
  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    const at = tabs.findIndex(([t]) => t === active)
    const to =
      e.key === "ArrowRight" || e.key === "ArrowDown" ? at + 1
      : e.key === "ArrowLeft" || e.key === "ArrowUp" ? at - 1
      : e.key === "Home" ? 0
      : e.key === "End" ? tabs.length - 1
      : null
    if (to === null) return
    e.preventDefault()
    const next = (to + tabs.length) % tabs.length
    onChange(tabs[next][0])
    ;(e.currentTarget.children[next] as HTMLElement).focus()
  }
  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className="tabs" onKeyDown={onKeyDown}>
        {tabs.map(([tab, text]) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`${id}-${tab}`}
            aria-selected={tab === active}
            aria-controls={`${id}-panel`}
            tabIndex={tab === active ? 0 : -1}
            data-play={tab === active || undefined}
            onClick={() => onChange(tab)}
          >
            {text}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`} className="tab-panel" tabIndex={0}>
        {children}
      </div>
    </div>
  )
}
