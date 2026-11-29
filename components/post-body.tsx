// Draws a post's plain text: blocks split by blank lines, "# " and "## "
// headings, https links. Everything else stays text, so nothing in a post can
// become markup.
import type { ReactNode } from "react"
import { blocks } from "@/lib/gallery/posts"
import { Ext } from "./content"

const LINK = /\[([^\]\n]{1,200})\]\((https:\/\/[^\s()]{1,500})\)|(https:\/\/[^\s<>()]{1,500})/g

function safeHref(raw: string): string | null {
  try {
    const url = new URL(raw)
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

export function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let at = 0
  for (const m of text.matchAll(LINK)) {
    // A bare link keeps a full stop or comma that ends the sentence out of the address.
    const raw = m[3] ? m[3].replace(/[.,;:!?]+$/, "") : m[2]
    const href = safeHref(raw)
    if (!href) continue
    const end = m.index + (m[3] ? raw.length : m[0].length)
    out.push(text.slice(at, m.index), <Ext key={m.index} href={href}>{m[1] ?? raw}</Ext>)
    at = end
  }
  out.push(text.slice(at))
  return out
}

export function PostBody({ body }: { body: string }) {
  return (
    <div className="post-body">
      {blocks(body).map((block, i) => {
        const line = block.replace(/\n/g, " ")
        if (line.startsWith("## ")) return <h3 key={i}>{inline(line.slice(3))}</h3>
        if (line.startsWith("# ")) return <h2 key={i}>{inline(line.slice(2))}</h2>
        return <p key={i}>{inline(line)}</p>
      })}
    </div>
  )
}
