# How it is put together

RejectOS is a Next.js App Router site with React and TypeScript. It has four runtime packages (`next`, `react`, `react-dom` and `sharp`); the window manager, terminal, games and apps are written in this repository.

## A URL is a window

- `app/layout.tsx` is the minimal document: fonts, metadata defaults and a small script that applies saved preferences before the first paint.
- `app/(os)/layout.tsx` renders the shell around every page.
- Each page is a Server Component that puts its content in a window (`os/app-window.tsx`). The HTML therefore holds the real content, and the site reads and links with JavaScript turned off.
- Once the page is live, `os/shell/shell.tsx` keeps the windows it has already received, so opening another app keeps the first one on screen. The window manager's state is one small store (`os/wm/store.ts`) on `useSyncExternalStore`.
- If the first page is only text and links (the `STILL` list in `os/app-window.tsx`), its window is not rebuilt when the page goes live. It stays where the server drew it and the shell takes it over when you move to another page. Apps with state of their own are drawn by the shell from the start.
- The start menu, the shortcut sheet, notices, the restart log and the power screens are loaded when first needed.
- Opening a window adds a history entry, focusing one replaces the address, and closing one hands the address to the next. On phones windows are full screen and Back closes them.

## One source for content

```
content/  ->  lib/registry.ts  ->  pages, sitemap, share cards, structured data,
                                   launcher, file system, terminal
```

- Every fact lives in `content/`. `content/friends.json` is the one file friends edit.
- `lib/registry.ts` derives every route with its title, description, icon and `updated` date. It checks the records while the site builds, so a broken link or a duplicate slug fails the build.
- When you change what a page says, change that record's `updated` date: it is the sitemap's `lastmod`. Build time is never used.

## Search and sharing

| What | Where |
|---|---|
| Title, description, canonical, social tags | `lib/seo.ts` |
| Share cards, 1200 by 630, drawn at build time | `lib/cards.ts` and `app/og/[...path]/route.tsx` |
| Structured data | `lib/jsonld.ts`, added to each window by `os/app-window.tsx` |
| Sitemap, robots, web app manifest | `app/sitemap.ts`, `app/robots.ts`, `app/manifest.ts` |
| Removed and moved addresses | `lib/moved.json`: moved ones redirect permanently, removed ones answer 410 through `app/gone` |

Photo albums share their first photo instead of a drawn card.

## The interactive parts

| Folder | What |
|---|---|
| `os/shell/` | Desktop, taskbar, start menu, tray, selection, boot and power screens |
| `os/apps/` | Apps and game boards. Each is fetched the first time its window opens (`os/apps/lazy.tsx`) |
| `os/games/` | Game rules with no browser code, tested directly |
| `os/term/` | The terminal's file system, parser and commands, with no browser code. Output is always text, never HTML, and nothing is evaluated |
| `os/*.ts` | Small stores the apps share: notes, pictures, trash, preferences, scores, notices |

Visitor data (preferences, window layout, notes, drawings, scores) stays in the visitor's browser under the `rejectos:v1:` prefix. Settings can erase it.

## Server code

- `lib/github.server.ts` reads public GitHub activity on the server, refreshed hourly. The optional token never reaches the browser.
- `lib/youtube.server.ts` reads the YouTube channel feed the same way. Only video ids, titles and dates are kept, as text.
- `lib/gallery/` and `lib/admin/` are the Photos store and the owner's sign in. They are off unless the server is configured, and every change checks origin, session and a CSRF token. See [admin.md](admin.md).
- `lib/headers.ts` is the single list of security headers. `next.config.ts` sends them and the `/security` page explains them.

## Tests

| Folder | Runs |
|---|---|
| `tests/unit/` | Content, game, shell, app and admin rules without a browser |
| `tests/e2e/` | Desktop and phone behaviour against a production build, plus search metadata |
| `tests/gate/` | Key flows in three engines at three widths, and axe on every app in both themes |

On plain `http://localhost` WebKit upgrades requests to https, so the test helpers remove that one policy directive from pages in WebKit; everything else of the policy stays on. The admin suite runs once, in Chromium: it shares one gallery and a few sign in slots, and WebKit refuses the secure session cookie without https.
