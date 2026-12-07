# Deploying and rolling back

The site is one Node process (`next start`) behind a proxy or CDN. There is no database. The only data on the server is the photo folder.

## What the server needs

- Node 22.12 or newer, and git.
- A process manager that restarts the app and supplies its environment (systemd, a hosting panel, or similar).
- Exactly one server process. Admin sessions, sign in limits and the queue that writes the photo index live in its memory, so with a cluster mode or a second instance the owner is signed out at random, the limits multiply and two edits at once can lose one. During a release, stop the old process before the new one takes over.
- HTTPS in front of it. The security headers assume the public site is only reached over HTTPS.

## Settings

Everything is optional. Set these where the service gets its environment, or in a `.env` file in the app folder (git ignores it). Never put them in the repository.

| Variable | What it does |
|---|---|
| `GITHUB_TOKEN` | A fine grained token with public read access only, for a higher GitHub rate limit on the Activity page. |
| `CF_ANALYTICS_TOKEN` | Optional. Counts visits with Cloudflare Web Analytics: in Cloudflare add the site with the manual JavaScript snippet (not automatic setup) and copy its token. Set it for the build too. The Privacy page and security policy change with it. |
| `GALLERY_DIR` | Absolute folder where photos are kept, somewhere updates do not delete. It may be a subfolder of the app folder; see [admin.md](admin.md). Without it Photos is empty and the admin is off. |
| `ADMIN_PASSWORD_HASH` | From `npm run admin:hash`. |
| `ADMIN_SESSION_SECRET` | From `npm run admin:hash`. |
| `ADMIN_TOTP_SECRET` | Optional second factor, from `npm run admin:hash -- --totp`. |
| `ADMIN_ORIGIN` | The origin allowed to send admin changes. Defaults to `https://rejectmodders.dev`. |
| `ADMIN_CLIENT_IP_HEADER` | The header your edge overwrites with the visitor's address. Defaults to `cf-connecting-ip`. |

Read [admin.md](admin.md) before turning the admin on: it covers locking the origin to your proxy, upload size limits, Cloudflare Access and backups.

## Deploy a release

Keeping each release in its own folder means the running site is never half built, and going back takes seconds.

```bash
version=v2.0.1
git clone --depth 1 --branch "$version" https://github.com/RejectModders/rejectmodders.dev.git "releases/$version"
cd "releases/$version"
npm ci                      # building needs the development packages
GALLERY_DIR=/srv/rejectmodders/gallery npm run build   # the same folder as the service, see docs/admin.md section 9
npm prune --omit=dev        # production keeps only what it runs
cd ../..
ln -sfn "releases/$version" current
# restart the service, which runs `npm start` inside ./current
```

`npm start` listens on port 3001 on `127.0.0.1` only, so run the proxy or Cloudflare Tunnel on the same machine; nobody can reach the app around it and send their own address headers.

A host that needs the site to listen on every address (a Pterodactyl container, for example) changes that: `next start -H 0.0.0.0 -p <port>` can then be reached by anyone who learns the address and port, without Cloudflare. They can send a made up `cf-connecting-ip`, which defeats per address sign in limits, Cloudflare Access and its firewall rules, and the traffic between Cloudflare and the site may not be encrypted. Either run `cloudflared` (a Cloudflare Tunnel) inside the same container and keep the site on `127.0.0.1`, or allow only Cloudflare's address ranges to reach the port and set Cloudflare's SSL mode to Full (strict) with a certificate on the site. Both install steps should report no vulnerabilities and no deprecation warnings; stop if they do not.

Updating a single checkout in place also works (`git fetch --tags`, `git checkout "$version"`, the same four commands, then restart), but the site may serve errors while it builds.

## Updating itself on a Pterodactyl container

On a container whose root (`/home/container`) is the site folder, the site can install new releases itself each time it starts. The startup line is:

```bash
node scripts/update.mjs && node node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${SERVER_PORT}
```

Nothing in it fetches a package at start (no `npx`). `scripts/update.mjs` always ends with exit code 0, so a failed check never keeps the site down.

### What it does at each start

1. Asks GitHub's public API for the latest release (with `GITHUB_TOKEN` from the environment or `.env` if set, sent to api.github.com only). Any error, or no answer within two minutes, means no update this time.
2. Checks it (see the list below), downloads the tarball of that exact commit into `.update/incoming/`, unpacks it itself and compares every file with the commit's tree.
3. Runs `npm audit --package-lock-only --audit-level=high` on the release's own lockfile.
4. With the site stopped, copies every file about to change or go to `.update/previous/`, writes the new files and removes the ones the new release no longer has.
5. Runs `npm ci --omit=dev` from the release's lockfile (which deletes `node_modules` first, so nothing stale survives; npm's cache is `.update/npm-cache` and is removed afterwards), then `npm run build`.

Each step writes one line starting with `[update]` to the console. The state (installed tag and commit, the last check and its result, failed tags) is in `.update/state.json`. No token or `.env` value is ever written to either.

The first start after the updater was installed by hand has no state yet. It runs the same `npm ci --omit=dev` and `npm run build` before the site starts, so the container ends up exactly as an update leaves it. The same happens whenever the version in `package.json` is not the one the state file records, for example after a release was unpacked by hand again.

### What it refuses

A release is installed only when all of these hold. Anything else leaves the site as it is and is logged.

- The tag is `vX.Y.Z`, newer than the version in `package.json`, and not in the failed list.
- `refs/tags/<tag>` is an annotated tag (a lightweight tag carries no signature) whose OpenPGP signature checks out on the server against the key in `scripts/update/release-key.pem` (fingerprint ending `ACEDEAE0`). The signed text names this tag and the commit, and the tag object rebuilt from it has the sha the ref points at. GitHub must call the signature verified as well, but its word alone is not enough: a stolen account could add a key there.
- The commit is on `main`: it is main's head or behind it, compared by sha. A tag named `main` refuses every release, since it could stand in for the branch.
- The tarball holds only plain files and folders inside the release (no links, devices, absolute paths or `..`), stays under 30 MB packed, 150 MB unpacked and 3,000 entries, and matches the commit's tree file by file, with nothing added or missing.
- `package.json` in it carries the tag's version.
- `npm audit` finds no high or critical advisory. A registry that does not answer refuses the release too; it is tried again at the next start.

### Never touched

`.env` and every other `.env*` file, `gallery/` and the `GALLERY_DIR` folder when it is inside the site folder, `.update/` itself, and any file that neither the old nor the new release lists.

### Going back

- **A failed install or build:** the old files come back from `.update/previous/`, the old version is installed and built again, and the tag is marked failed.
- **A kill halfway (a restart, a crash, the container stopping):** the next start sees the unfinished update in the state file and does the same before anything else.
- **Three starts within 15 minutes of an install:** taken as a crash loop. The old version comes back and the new tag is marked failed. Two restarts of your own right after an update count too.

A failed tag is skipped from then on. To try it again, remove it from `"failed"` in `.update/state.json` and restart.

### Once, by the owner

1. Install the first release that has the updater by hand (Unarchive, as before).
2. Change the startup line in the panel to the one above.
3. Make sure crash detection is on for the server, so Wings restarts the site after a crash. The admin's **Restart and update** depends on it (see below).
4. Allow the hidden `.update/` folder in the site folder (the old files and the download, about 20 MB).
5. On GitHub, add a ruleset for `v*` tags (only you may create, move or delete them) and turn on immutable releases.

From then on a release is: the version pull request, `git tag -s v<version>` on main, push the tag, publish the release. The release tag check fails the tag if it is not signed with the release key or not on main. The zip is optional.

The signing key is the anchor. It can only change in a release signed by the old key, which brings the new `release-key.pem`.

### Restart and update from the admin

The Security panel of the admin shows the version running, GitHub's latest release and whether it passes the checks above up to the download (version, signed tag, on main; nothing is downloaded and npm audit is not run), and what the last start recorded in `.update/state.json`. The check runs at most every ten minutes and the page never waits more than a few seconds for it. GitHub is only asked when the site started through the startup line above, which the panel tells from a `lastCheck` in the state file written shortly before the process started.

**Restart and update** asks for the code from the authenticator app (the password when the second factor is off), then ends the process with exit code 75 once the answer is sent. Nothing else happens there: the startup line runs again, and `scripts/update.mjs` installs whatever passes every check, exactly as at any other start. The request names no version, address or file, so a stolen session can at most take the site down for a few minutes; it cannot choose what runs. One restart per ten minutes is allowed, recorded in `.update/restart.json` so it holds across the restart. Each one logs an `admin.update-restart` line.

The site only comes back if Wings starts it again:

- **Crash detection must be on** for the server in the panel. Wings treats any exit code other than 0 as a crash, so 75 counts; with crash detection off the site stays stopped until you press Start.
- Wings sets no number of restarts. It restarts after every crash unless the previous crash was less than 60 seconds earlier (`crash_detection.timeout` in the node's Wings `config.yml`, 60 by default); then it leaves the server stopped. Restarts from the admin are at least ten minutes apart, but a new release that crashes at once twice in a row is: Wings then stops trying. Press Start in the panel; the third start within 15 minutes of the install puts the old version back.
- The site is down while the start checks, installs and builds: a few minutes, about as long as a build by hand. Every session ends, so sign in again afterwards.

## Check it

```bash
curl -fsS https://rejectmodders.dev/api/status      # shows the version now running
node scripts/seo-check.mjs https://rejectmodders.dev
```

Then open the home page, one project page and `/photos`. If a CDN caches the icons, the web app manifest or other files from `public/`, purge them after a release that changes them. After the first RejectOS release, submit `https://rejectmodders.dev/sitemap.xml` again in Search Console.

## Roll back

Point `current` at the previous release folder and restart:

```bash
ln -sfn releases/<previous> current
```

If the folder is gone, deploy that tag again with the steps above. There is no data migration to undo, and the photo folder is outside the releases, so it is left as it is. Releases before 2.0.0 have no Photos app and ignore the folder.

## Releases

1. Set the version in `package.json` and `package-lock.json` (`npm version <version> --no-git-tag-version`) in the pull request that prepares the release.
2. After it merges and CI is green, tag that commit `v<version>` and push the tag. A workflow fails the tag if it does not match the version.
3. Publish a GitHub Release titled with the tag alone. Its body is the list of changes, any manual deploy steps and the rollback steps.

## Repository settings

Turn on Dependabot alerts, secret scanning with push protection, and code scanning (the CodeQL workflow provides the results, so leave default setup off). The weekly SEO check reads an optional `PSI_API_KEY` secret to add PageSpeed field data.
