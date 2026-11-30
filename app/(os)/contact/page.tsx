import { Ext, Header, Socials } from "@/components/content"
import { EmailLink, EmailText } from "@/components/email"
import { profile } from "@/content/profile"
import { pageMetadata } from "@/lib/seo"
import { AppWindow } from "@/os/app-window"
import { Icon } from "@/os/icons"

export const metadata = pageMetadata("/contact")

export default function Contact() {
  const ways = [
    { icon: "mail" as const, title: "Email", body: `${profile.email}. Best for anything serious.`, href: `mailto:${profile.email}`, label: "Send an email" },
    { icon: "code" as const, title: "GitHub", body: "github.com/RejectModders. Issues and pull requests welcome.", href: profile.links.github, label: "Open GitHub" },
    { icon: "users" as const, title: "Discord", body: "RejectModders. Send a message and say hi.", href: profile.links.discord, label: "Open Discord" },
  ]
  return (
    <AppWindow href="/contact">
      <article className="doc">
        <Header
          kicker="contact.md"
          title="Get in touch"
          lede={`Whether it's a project, security stuff or you just want to chat, I'm usually around. ${profile.responseTime}`}
        />
        <ul className="cards">
          {ways.map((w, i) => (
            <li key={w.title} className="card">
              <div className="card-top"><Icon name={w.icon} size={20} /></div>
              <h2 className="card-title">{w.title}</h2>
              <p>{w.href.startsWith("mailto:") ? <EmailText>{w.body}</EmailText> : w.body}</p>
              {w.href.startsWith("mailto:") ? (
                <EmailLink address={profile.email} label={w.label} className={i === 0 ? "btn btn-primary" : "btn"} />
              ) : (
                <Ext href={w.href} className="btn">{w.label}</Ext>
              )}
            </li>
          ))}
        </ul>
        <section aria-labelledby="elsewhere">
          <h2 id="elsewhere">Elsewhere</h2>
          <Socials />
        </section>
        <p className="muted" style={{ marginTop: 20 }}>
          Based in {profile.location.display}. Found a security issue on one of my sites? Email me; the details are in{" "}
          <a href="/.well-known/security.txt">security.txt</a>.
        </p>
      </article>
    </AppWindow>
  )
}
