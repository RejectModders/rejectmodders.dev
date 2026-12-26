import Link from "next/link"

// Only reached outside the desktop, where the admin area is switched off.
export default function NotFound() {
  return (
    <main className="doc bare">
      <h1>No such file</h1>
      <p>Nothing lives at this address.</p>
      <p className="mt-16">
        <Link href="/" className="btn btn-primary">Back to RejectOS</Link>
      </p>
    </main>
  )
}
