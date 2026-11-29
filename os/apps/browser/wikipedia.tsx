"use client"

// Search results and article introductions from Wikipedia's public API, the
// one outside host this page may talk to. Nothing is sent until a search.
import { useEffect, useState, type ReactNode } from "react"

const API = "https://en.wikipedia.org/w/api.php?format=json&formatversion=2&origin=*&action=query"

export const webSearch = (query: string) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`
const articleUrl = (id: number) => `https://en.wikipedia.org/?curid=${id}`

type State<T> = { data?: T; failed?: boolean }

function useApi<T>(url: string, attempt: number): State<T> {
  const key = `${attempt} ${url}`
  const [state, setState] = useState<State<T> & { key: string }>({ key })
  useEffect(() => {
    const abort = new AbortController()
    fetch(url, { signal: abort.signal, credentials: "omit", referrerPolicy: "no-referrer" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: T) => setState({ key, data }))
      .catch(() => !abort.signal.aborted && setState({ key, failed: true }))
    return () => abort.abort()
  }, [url, key])
  // An answer to an earlier question is not shown for this one.
  return state.key === key ? state : {}
}

function Waiting({ failed, retry, children }: { failed?: boolean; retry(): void; children: ReactNode }) {
  if (!failed) return <p role="status" className="muted">{children}</p>
  return (
    <div role="alert">
      <p>Could not reach Wikipedia.</p>
      <p><button type="button" className="btn" onClick={retry}>Try again</button></p>
    </div>
  )
}

const OutLink = ({ href, children, primary }: { href: string; children: ReactNode; primary?: boolean }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={primary ? "btn btn-primary" : "btn"}>
    {children}
    <span className="sr-only"> (opens in a new tab)</span>
  </a>
)

/** Snippets arrive as markup. Only their text is used. */
const textOf = (html: string) => new DOMParser().parseFromString(html, "text/html").body.textContent ?? ""

interface Search {
  query?: { search?: { pageid: number; title: string; snippet: string }[] }
}

export function Results({ query, open }: { query: string; open(id: number): void }) {
  const [attempt, setAttempt] = useState(0)
  const { data, failed } = useApi<Search>(`${API}&list=search&srlimit=10&srsearch=${encodeURIComponent(query.slice(0, 250))}`, attempt)
  const results = data?.query?.search ?? []
  return (
    <div className="doc">
      <h2 className="web-title">{query}</h2>
      <p className="row">
        <OutLink href={webSearch(query)} primary>Search the web instead</OutLink>
        <span className="muted">Results here come from Wikipedia.</span>
      </p>
      {!data ? (
        <Waiting failed={failed} retry={() => setAttempt((a) => a + 1)}>Searching Wikipedia</Waiting>
      ) : results.length === 0 ? (
        <p role="status">Wikipedia has nothing for that.</p>
      ) : (
        <ol className="results" aria-label="Search results">
          {results.map((r) => (
            <li key={r.pageid}>
              <button type="button" onClick={() => open(r.pageid)}>{r.title}</button>
              <span className="results-url">{articleUrl(r.pageid)}</span>
              <p>{textOf(r.snippet)}</p>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

interface Extract {
  query?: { pages?: { title?: string; extract?: string }[] }
}

export function Article({ id }: { id: number }) {
  const [attempt, setAttempt] = useState(0)
  const { data, failed } = useApi<Extract>(`${API}&prop=extracts&exintro=1&explaintext=1&pageids=${id}`, attempt)
  const found = data?.query?.pages?.[0]
  return (
    <div className="doc">
      {!data ? (
        <Waiting failed={failed} retry={() => setAttempt((a) => a + 1)}>Loading from Wikipedia</Waiting>
      ) : (
        <article>
          <h2 className="web-title">{found?.title ?? "No such article"}</h2>
          {(found?.extract ?? "").split("\n").filter(Boolean).map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <p className="row" style={{ marginTop: 20 }}>
            <OutLink href={articleUrl(id)} primary>Read the full article</OutLink>
          </p>
          <p className="muted">Text from Wikipedia, under the CC BY-SA 4.0 licence.</p>
        </article>
      )}
    </div>
  )
}

export function Elsewhere({ url, search }: { url: string; search(query: string): void }) {
  const host = new URL(url).host
  return (
    <div className="doc">
      <h2 className="web-title">{host} opens in a real tab</h2>
      <p>This browser shows its own pages and Wikipedia. It never frames or relays other sites.</p>
      <p className="row" style={{ marginTop: 16 }}>
        <OutLink href={url} primary>Open {host}</OutLink>
        <button type="button" className="btn" onClick={() => search(host)}>Search Wikipedia for it</button>
      </p>
      <p className="muted code" style={{ marginTop: 12 }}>{url}</p>
    </div>
  )
}
