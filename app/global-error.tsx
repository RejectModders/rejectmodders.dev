"use client"

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 32, background: "#14110f", color: "#f3ece4" }}>
        <h1>RejectOS stopped</h1>
        <p>Something went wrong loading the site.</p>
        <button type="button" onClick={reset}>Try again</button>
      </body>
    </html>
  )
}
