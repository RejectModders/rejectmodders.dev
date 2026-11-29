// Share cards: a RejectOS window carrying the page title, drawn at build time.
// The mark and all text stay inside the central 630 by 630 square, which is
// what apps that crop the image to a square keep.
import { ImageResponse } from "next/og"
import { CARD_SIZE, cards } from "@/lib/cards"
import { textNotFound } from "@/lib/http"
import { MARK_CUT } from "@/os/mark"

export const dynamic = "force-static"
export const dynamicParams = false

export function generateStaticParams() {
  return cards.map((c) => ({ path: `${c.key}.png`.split("/") }))
}

const colour = { bg: "#14110f", surface: "#1b1714", bar: "#231e1a", line: "#5a4b3f", text: "#f3ece4", dim: "#b0a497", accent: "#ff5347" }

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const key = (await params).path.join("/").replace(/\.png$/, "")
  const card = cards.find((c) => c.key === key)
  if (!card) return textNotFound()
  const size = card.title.length <= 12 ? 82 : card.title.length <= 24 ? 60 : 46
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: "48px 80px", background: colour.bg }}>
        <div style={{ display: "flex", flexDirection: "column", width: "100%", background: colour.surface, border: `2px solid ${colour.line}`, borderTop: `6px solid ${colour.accent}` }}>
          <div style={{ display: "flex", position: "relative", alignItems: "center", justifyContent: "center", height: 66, background: colour.bar, borderBottom: `2px solid ${colour.line}`, color: colour.dim, fontSize: 26 }}>
            <div style={{ display: "flex", maxWidth: 500, overflow: "hidden", whiteSpace: "nowrap" }}>{card.path}</div>
            <div style={{ display: "flex", position: "absolute", right: 22, top: 22, gap: 16 }}>
              {[colour.line, colour.line, colour.accent].map((fill, i) => (
                <div key={i} style={{ width: 20, height: 20, background: fill }} />
              ))}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            <svg width={80} height={80} viewBox="0 0 16 16">
              <path fill={colour.accent} d="M0 0h16v16H0z" />
              <path fill={colour.surface} d={MARK_CUT} />
            </svg>
            <div style={{ display: "flex", justifyContent: "center", width: 510, marginTop: 26, color: colour.text, fontSize: size, lineHeight: 1.15 }}>{card.title}</div>
            <div style={{ display: "flex", justifyContent: "center", width: 510, marginTop: 18, color: colour.dim, fontSize: 28, lineHeight: 1.35 }}>{card.line}</div>
            <div style={{ display: "flex", marginTop: 28, color: colour.accent, fontSize: 26 }}>RejectOS | rejectmodders.dev</div>
          </div>
        </div>
      </div>
    ),
    CARD_SIZE,
  )
}
