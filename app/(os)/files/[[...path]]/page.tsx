import Link from "next/link"
import { notFound } from "next/navigation"
import { walkVfs } from "@/lib/registry"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Selectable } from "@/os/apps/selectable"
import { Icon } from "@/os/icons"

type Props = { params: Promise<{ path?: string[] }> }

export const dynamicParams = false

const folders = () => walkVfs().filter((n) => n.children)
const hrefOf = (path?: string[]) => (path?.length ? `/files/${path.join("/")}` : "/files")

export function generateStaticParams() {
  return folders().map((n) => ({ path: n.path === "/" ? [] : n.path.slice(1).split("/") }))
}

export async function generateMetadata({ params }: Props) {
  const href = hrefOf((await params).path)
  return folders().some((n) => n.href === href) ? pageMetadata(href) : {}
}

export default async function Files({ params }: Props) {
  const href = hrefOf((await params).path)
  const dir = folders().find((n) => n.href === href)
  if (!dir?.children) notFound()
  const parent = dir.path === "/" ? null : folders().find((n) => n.children?.some((c) => c.path === dir.path))

  return (
    <AppWindow href={href}>
      <article className="doc doc-wide files">
        <span className="kicker">Files</span>
        <h1 className="code" style={{ fontSize: 24 }}>{dir.path}</h1>
        <Selectable>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th scope="col">Name</th><th scope="col">Opens</th></tr>
            </thead>
            <tbody>
              {parent && (
                <tr data-item>
                  <td><Link href={parent.href} className="row"><Icon name="folder" size={16} /> ..</Link></td>
                  <td className="muted">Parent folder</td>
                </tr>
              )}
              {dir.children.map((c) => (
                <tr key={c.path} data-item>
                  <td>
                    <Link href={c.href} className="row" style={{ gap: 8 }}>
                      <Icon name={c.children ? "folder" : "file"} size={16} />
                      <span className="code">{c.name}{c.children ? "/" : ""}</span>
                    </Link>
                  </td>
                  <td className="muted">{c.children ? `${c.children.length} items` : c.href}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </Selectable>
      </article>
    </AppWindow>
  )
}
