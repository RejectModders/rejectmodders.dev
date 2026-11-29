import Link from "next/link"

// Only reached outside the desktop, where the admin area is switched off.
export default function NotFound() {
  return (
    <main className="doc" style={{ margin: "0 auto", padding: 24 }}>
      <h1>No such file</h1>
      <p>Nothing lives at this address.</p>
      <p style={{ marginTop: 16 }}>
        <Link href="/" className="btn btn-primary">Back to RejectOS</Link>
      </p>
    </main>
  )
}
