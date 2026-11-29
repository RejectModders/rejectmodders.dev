// Printed lines: text nodes only, with addresses turned into links.
import { memo } from "react"
import type { Line, Span } from "../../term/types"
import { wm } from "../../wm/store"

const ADDRESS = /(https?:\/\/[^\s<>"'`)\]]*[^\s<>"'`)\].,;:]|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g

function Anchor({ href, children }: { href: string; children: string }) {
  if (href.startsWith("/")) {
    return (
      <a href={href} onClick={(e) => { e.preventDefault(); wm.go(href) }}>
        {children}
      </a>
    )
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  )
}

function Piece({ span }: { span: Span }) {
  const className = span.c && `c-${span.c}`
  if (span.href) {
    return (
      <span className={className}>
        <Anchor href={span.href}>{span.t}</Anchor>
      </span>
    )
  }
  const parts = span.t.split(ADDRESS)
  if (parts.length === 1) return className ? <span className={className}>{span.t}</span> : span.t
  return (
    <span className={className}>
      {parts.map((part, i) =>
        i % 2 ? (
          <Anchor key={i} href={part.startsWith("http") ? part : `mailto:${part}`}>{part}</Anchor>
        ) : (
          part
        ),
      )}
    </span>
  )
}

export const Row = memo(function Row({ line }: { line: Line }) {
  return (
    <div className="t-line">
      {line.map((span, i) => (
        <Piece key={i} span={span} />
      ))}
    </div>
  )
})
