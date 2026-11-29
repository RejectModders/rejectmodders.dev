"use client"

import Link from "next/link"

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="win" data-focused data-app="error" role="alert">
      <div className="win-body">
        <article className="doc">
          <span className="kicker">Error</span>
          <h1>This app stopped</h1>
          <p className="lede">Something went wrong while it was running. The rest of RejectOS is fine.</p>
          <p className="row">
            <button type="button" className="btn btn-primary" onClick={reset}>Reload app</button>
            <Link href="/" className="btn">Go home</Link>
          </p>
        </article>
      </div>
    </div>
  )
}
