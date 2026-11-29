# rejectmodders.dev

My personal site: RejectOS, a small operating system that runs in the browser. Every app is a real page with its own address, rendered on the server and opened as a window.

## Run it

```bash
npm ci
npm run dev        # http://localhost:3001
npm run build
npm run lint
npm run typecheck
npm run test:e2e   # builds, then runs the Playwright suites headless
```

Node 22 or newer.

## Where things live

| Path | What |
|---|---|
| `content/` | Every fact on the site: profile, projects, ventures, skills, timeline, resume, games, friends |
| `lib/registry.ts` | Routes, titles, descriptions, the launcher index and the file system, derived from `content/` |
| `app/(os)/` | One folder per app; each page renders its content inside a window |
| `os/` | The shell: window manager, taskbar, start menu, tray, power screens, desktop selection and the stores apps share |
| `os/term/` | The terminal's shell: file system, parser and commands, with no browser code, so it is tested directly |
| `os/apps/` | The interactive parts of apps and games, each loaded the first time its window opens (`lazy.tsx`) |
| `os/games/` | Game rules with no browser code, so they are tested directly |
| `tests/` | Playwright: `unit/` for content, shell, game and app rules, `e2e/` for the desktop and phone shells |

## Adding yourself to the friends list

If we actually know each other, open a pull request that adds you to `content/friends.json`:

```json
{
  "name": "Your Name",
  "isGF": false,
  "github": "https://github.com/your-username",
  "twitter": null,
  "website": "https://your.site",
  "youtube": null,
  "avatar": null
}
```

Only public links go here; email addresses and Discord ids are not published. With `avatar` left as `null` your GitHub picture is used. For your own image, add it to `public/friends/` and set `"avatar": "/friends/yourname.png"`.

Run `npm run dev`, open http://localhost:3001/friends to check your card, then open the pull request against `main`.

## Security

Found a problem? See [security.txt](https://rejectmodders.dev/.well-known/security.txt) or email liam@rejectmodders.dev.
