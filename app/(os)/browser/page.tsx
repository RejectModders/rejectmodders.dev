import Link from "next/link"
import { Ext, ProjectList } from "@/components/content"
import { ResumeDocument } from "@/components/resume-document"
import { profile } from "@/content/profile"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Browser } from "@/os/apps/browser/browser"

export const metadata = pageMetadata("/browser")

const sites = [
  { name: "vulnradar.dev", about: "Scan a website for vulnerabilities.", href: "https://vulnradar.dev" },
  { name: "wslatl.com", about: "VPS, dedicated and game server hosting.", href: "https://wslatl.com" },
  { name: "GitHub", about: "The code behind most of this.", href: profile.links.github },
]

function StartPage() {
  return (
    <div className="doc">
      <h2 className="web-title">Start page</h2>
      <form className="web-search" role="search" action="/browser">
        <input type="text" name="q" aria-label="Search Wikipedia" placeholder="Search Wikipedia" autoComplete="off" />
        <button type="submit" className="btn btn-primary">Search</button>
      </form>
      <p className="muted">What you search is sent to Wikipedia, and the results show here.</p>
      <ul className="cards" style={{ marginTop: 22 }}>
        <li className="card">
          <h3><Link href="/resume" className="card-link" prefetch={false}>Resume</Link></h3>
          <p>Experience, skills and projects on one page.</p>
        </li>
        <li className="card">
          <h3><Link href="/projects" className="card-link" prefetch={false}>Projects</Link></h3>
          <p>Everything public, with links to the code.</p>
        </li>
        {sites.map((s) => (
          <li key={s.href} className="card">
            <h3><Ext href={s.href} className="card-link">{s.name}</Ext></h3>
            <p>{s.about} Opens in a new tab.</p>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function BrowserPage() {
  return (
    <AppWindow href="/browser">
      <Browser
        pages={{
          home: <StartPage />,
          resume: <ResumeDocument heading="h2" />,
          projects: (
            <div className="doc doc-wide">
              <h2 className="web-title">Projects</h2>
              <ProjectList />
            </div>
          ),
        }}
      />
    </AppWindow>
  )
}
