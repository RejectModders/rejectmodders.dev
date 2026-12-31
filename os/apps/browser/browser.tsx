"use client"

// A small web browser: an address bar, back and forward, built in pages drawn
// on the server, Wikipedia search, and real tabs for everything else.
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react"
import { Icon, type IconName } from "../../icons"
import { wm } from "../../wm/store"
import { addressOf, parseAddress, type BuiltIn, type Page } from "./address"
import { Article, Elsewhere, Results } from "./wikipedia"

const titles: Record<BuiltIn, string> = { home: "Start page", resume: "Resume", projects: "Projects", history: "History" }
const titleOf = (p: Page) =>
  p.kind === "page" ? titles[p.name] : p.kind === "search" ? `Search: ${p.query}` : p.kind === "article" ? "Wikipedia article" : addressOf(p)

function Tool({ icon, label, ...rest }: { icon: IconName; label: string; onClick(): void; disabled?: boolean }) {
  return (
    <button type="button" className="web-btn" aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={16} />
    </button>
  )
}

export function Browser({ pages }: { pages: Record<Exclude<BuiltIn, "history">, ReactNode> }) {
  const [tab, setTab] = useState<{ stack: Page[]; at: number }>({ stack: [{ kind: "page", name: "home" }], at: 0 })
  const [visits, setVisits] = useState<{ key: number; page: Page }[]>([])
  const [reloads, setReloads] = useState(0)
  const current = tab.stack[tab.at]
  const [typed, setTyped] = useState<string | null>(null)
  const view = useRef<HTMLDivElement>(null)
  const count = useRef(0)

  useEffect(() => {
    view.current?.scrollTo({ top: 0 })
  }, [current, reloads])

  function go(page: Page) {
    setTyped(null)
    // Other pages of this site are apps of their own.
    if (page.kind === "app") return wm.go(page.href)
    // What was chosen on the page goes away with it, so the new page takes its focus.
    if (view.current?.contains(document.activeElement)) view.current.focus()
    setTab(({ stack, at }) =>
      addressOf(stack[at]) === addressOf(page) ? { stack, at } : { stack: [...stack.slice(0, at + 1), page], at: at + 1 },
    )
    if (!(page.kind === "page" && page.name === "history")) {
      const key = ++count.current
      setVisits((v) => [{ key, page }, ...v].slice(0, 50))
    }
  }

  const step = (by: -1 | 1) => {
    setTyped(null)
    setTab(({ stack, at }) => ({ stack, at: Math.max(0, Math.min(stack.length - 1, at + by)) }))
  }

  // Links on the built in pages that lead to other built in pages stay in the browser.
  function onClick(e: MouseEvent) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]")
    if (!a || a.target === "_blank" || a.origin !== location.origin || a.hash) return
    const page = parseAddress(a.pathname)
    if (page.kind !== "page") return
    e.preventDefault()
    e.stopPropagation()
    go(page)
  }

  return (
    <div className="app web">
      <h1 className="sr-only">Browser</h1>
      <div className="web-bar no-print">
        <Tool icon="chevron-left" label="Back" disabled={tab.at === 0} onClick={() => step(-1)} />
        <Tool icon="chevron-right" label="Forward" disabled={tab.at === tab.stack.length - 1} onClick={() => step(1)} />
        <Tool icon="reload" label="Reload" onClick={() => setReloads((r) => r + 1)} />
        <Tool icon="home" label="Start page" onClick={() => go({ kind: "page", name: "home" })} />
        <form
          className="web-address"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            go(parseAddress(typed ?? addressOf(current)))
            view.current?.focus()
          }}
        >
          <Icon name={current.kind === "page" ? "shield" : "globe"} size={14} />
          <input
            type="text"
            data-autofocus
            aria-label="Address or search"
            value={typed ?? addressOf(current)}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            enterKeyHint="go"
            onFocus={(e) => e.target.select()}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setTyped(null)}
          />
        </form>
        <Tool icon="clock" label="History" onClick={() => go({ kind: "page", name: "history" })} />
      </div>
      <div
        ref={view}
        className="web-view"
        tabIndex={-1}
        data-own-links
        data-page={current.kind === "page" ? current.name : current.kind}
        aria-label={titleOf(current)}
        onClickCapture={onClick}
        onSubmit={(e) => {
          // The start page's search box.
          const form = e.target as HTMLFormElement
          e.preventDefault()
          const query = new FormData(form).get("q")
          if (typeof query === "string" && query.trim()) go(parseAddress(query))
        }}
      >
        <div key={`${tab.at} ${reloads}`}>
          {current.kind === "search" && <Results query={current.query} open={(id) => go({ kind: "article", id })} />}
          {current.kind === "article" && <Article id={current.id} />}
          {current.kind === "external" && <Elsewhere url={current.url} search={(query) => go({ kind: "search", query })} />}
          {current.kind === "page" && current.name !== "history" && pages[current.name]}
          {current.kind === "page" && current.name === "history" && (
            <div className="doc">
              <h2 className="web-title">History</h2>
              {visits.length === 0 ? (
                <p>Nothing yet. Pages you visit in this window are listed here until it closes.</p>
              ) : (
                <>
                  <p><button type="button" className="btn" onClick={() => setVisits([])}>Clear history</button></p>
                  <ol className="results">
                    {visits.map((v) => (
                      <li key={v.key}>
                        <button type="button" onClick={() => go(v.page)}>{titleOf(v.page)}</button>
                        <span className="results-url">{addressOf(v.page)}</span>
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
