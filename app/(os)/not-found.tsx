import Link from "next/link"
import { apps } from "@/lib/registry"
import { NotFoundWindow } from "@/os/apps/not-found-window"

export const metadata = { title: { absolute: "No such file | RejectModders" }, robots: { index: false } }

export default function NotFound() {
  return (
    <NotFoundWindow>
      <article className="doc">
        <span className="kicker">Error 404</span>
        <h1>No such file</h1>
        <p className="lede">Nothing lives at this address. It may have moved, or it never existed.</p>
        <h2>Try one of these</h2>
        <ul className="links">
          {apps.filter((a) => a.index).slice(0, 8).map((a) => (
            <li key={a.href}><Link href={a.href} className="btn">{a.name}</Link></li>
          ))}
        </ul>
      </article>
    </NotFoundWindow>
  )
}
