# rejectmodders.dev

[![rejectmodders.dev security badge](https://vulnradar.dev/api/badge/ad116ba314133e28b11e2342411d87843d163883d1ed4f59862c727068812623)](https://vulnradar.dev/shared/ad116ba314133e28b11e2342411d87843d163883d1ed4f59862c727068812623)

The personal site of Liam Henry (RejectModders), built as **RejectOS**: a small operating system that runs in the browser. Every app is a real page with its own address, rendered on the server and opened as a window.

![The RejectOS desktop with the Home, Projects and Terminal windows open](public/screenshot.png)

- A desktop with windows, a taskbar, a start menu, drag selection and right click menus.
- On phones and tablets, a status bar, home screens you swipe between, a dock and full screen apps; a tablet can show two apps side by side.
- Projects, ventures, resume, timeline and friends as server rendered pages that read without JavaScript.
- A terminal with its own file system, games, everyday apps (notes, paint, calculator, clock) and a few hidden things.
- A Photos app with an owner only admin area for uploading albums.
- Light and dark themes, keyboard and touch support, reduced motion, and no analytics unless you turn them on.

## Set up

You need Node 22.12 or newer.

```bash
git clone https://github.com/RejectModders/rejectmodders.dev.git
cd rejectmodders.dev
npm ci
```

Nothing else is required. The optional settings are listed in [.env.example](.env.example) and explained in [docs/deployment.md](docs/deployment.md).

## Run

```bash
npm run dev      # development server on http://localhost:3001
npm run build    # production build
npm start        # serve the build on http://localhost:3001
```

## Test

```bash
npm run lint
npm run typecheck
npx playwright install chromium firefox webkit   # once
npm run test:e2e                                 # builds, then runs every suite headless
```

`npm run test:e2e` runs the unit tests, the desktop, phone and tablet suites in Chromium, Firefox and WebKit, key flows at phone, tablet and desktop widths in all three, and axe on every app in both themes. The specs start their own server on port 3100; set `E2E_PORT` if something else is using it. To run one part of the suite after `npm run build`:

```bash
npx playwright test --project=desktop seo
```

Two more checks run against a running site:

```bash
node scripts/seo-check.mjs http://localhost:3001

bash scripts/install-lighthouse.sh /tmp/lighthouse
LIGHTHOUSE_CLI=/tmp/lighthouse/node_modules/lighthouse/cli/index.js node scripts/lighthouse.mjs http://localhost:3001
```

## More

- [How it is put together](docs/architecture.md)
- [Deploying and rolling back](docs/deployment.md)
- [Photos and the admin area](docs/admin.md)
- [Contributing, including adding yourself to the friends list](CONTRIBUTING.md)
- [Reporting a security problem](SECURITY.md)

## Licence

The code is under the [MIT licence](LICENSE). The content is not: the writing, resume, photos, pictures, drawings, names and logos, and everything about the people listed as friends, stay with their owners and may not be reused without permission. If you build on this, replace what is in `content/` and `public/` with your own.
