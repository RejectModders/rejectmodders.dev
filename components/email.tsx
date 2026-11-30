// Cloudflare's email obfuscation rewrites addresses it finds in a page into a
// link that only works with its script. The comments here are its documented
// way to leave one as written. React cannot draw a comment, hence the markup.

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;")

const asWritten = (html: string) => <span style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: `<!--email_off-->${html}<!--/email_off-->` }} />

/** Plain text that contains an address. */
export const EmailText = ({ children }: { children: string }) => asWritten(escape(children))

export function EmailLink({ address, label = address, className }: { address: string; label?: string; className?: string }) {
  const style = className ? ` class="${escape(className)}"` : ""
  return asWritten(`<a href="mailto:${escape(address)}"${style}>${escape(label)}</a>`)
}
