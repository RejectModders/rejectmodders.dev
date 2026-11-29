import { jsonLdText } from "@/lib/jsonld"

export function JsonLd({ nodes }: { nodes: Record<string, unknown>[] }) {
  if (!nodes.length) return null
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(nodes) }} />
}
