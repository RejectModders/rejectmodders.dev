"use client"

// This page replaces the root layout, so it brings the style sheet itself.
import "./globals.css"

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body className="crash">
        <h1>RejectOS stopped</h1>
        <p>Something went wrong loading the site.</p>
        <button type="button" className="btn btn-primary" onClick={reset}>Try again</button>
      </body>
    </html>
  )
}
