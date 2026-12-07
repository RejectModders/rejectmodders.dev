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
node scripts/update.mjs ; node node_modules/next/dist/bin/next start -H 0.0.0.0 -p ${SERVER_PORT}
```

Nothing in it fetches a package at start (no `npx`). `scripts/update.mjs` catches its own errors and ends with exit code 0, even when one of its own files is damaged (it loads them inside the same `try`). It only loads the updater in `scripts/update/` and runs it. When those files do not load while an update is under way, that is while `.update/state.json` says the phase is `swapping`, `installing` or `restoring` (a kill while they were being replaced can leave new and old ones that do not fit together), it runs the whole copy saved in `.update/previous/scripts/update/` instead, which puts the old release back. The `;` rather than `&&` starts the site even if node itself fails on the script, so a broken updater can never keep the site down.

### What it does at each start

1. Takes `.update/lock`, so two starts never work on the folder at once. A lock from a process that is gone, or older than half an hour, is taken over, and on Linux also one whose pid now belongs to a process that started later than the one that wrote it.
2. Asks GitHub's public API for the latest release (with `GITHUB_TOKEN` from the environment or the `.env` files, read the way the site reads them, sent to api.github.com only). Any error, an answer over 1 MB (20 MB for a file list), or no answer within two minutes means no update this time.
3. Checks it (see the list below), downloads the tarball of that exact commit into `.update/incoming/`, unpacks it itself, works out the git tree id of what it unpacked (file contents and the executable bit, as git does) and requires the tree id the signed tag names.
4. Runs `npm audit --package-lock-only --audit-level=high` on the release's own lockfile, and checks there is room on the disk: twice the release, twice `node_modules` and once `.next`.
5. With the site stopped, copies every file about to change or go to `.update/previous/`, writes the new files (its own `scripts/update` files last) and removes the ones the new release no longer has.
6. Moves `node_modules` and `.next` to `.update/previous-node_modules` and `.update/previous-.next`, runs `npm ci --omit=dev` from the release's lockfile (npm's cache is `.update/npm-cache` and is removed afterwards), then `npm run build`.

Each step writes one line starting with `[update]` to the console; npm's output, when a step fails, follows on indented lines. Text from GitHub and from npm is stripped of control, format and bidi characters first. The state (installed tag and commit, the last check and a short form of its result, failed and held tags, and anything that needs your attention) is in `.update/state.json`, and the admin shows it. No token, and no value of a `.env` setting whose name holds TOKEN, SECRET, HASH, PASSWORD or KEY, is ever written to either. Panel variables with such names are hidden in the end of npm's output that a failed step prints, and only there. Values shorter than 8 characters are not hidden anywhere, since they would hide ordinary words, so make every secret longer than that.

The first start after the updater was installed by hand has no state yet. It runs the same `npm ci --omit=dev` and `npm run build` before the site starts, so the container ends up exactly as an update leaves it. The same happens whenever the version in `package.json` is not the one the state file records (for example after a release was unpacked by hand again), and whenever `node_modules` or `.next/BUILD_ID` is missing. `node_modules` and `.next` are moved aside for that build too and come back if it fails, so the site starts as it did before. After three failed tries in a row for one version the start stops trying and the admin says so; remove `"build"` from `.update/state.json` once the cause is fixed.

### What it refuses

A release is installed only when all of these hold. Anything else leaves the site as it is and is logged.

- The tag is `vX.Y.Z`, newer than the version in `package.json`, not in the failed list and not held (see Going back).
- `refs/tags/<tag>` is an annotated tag (a lightweight tag carries no signature) whose OpenPGP signature checks out on the server against the key in `scripts/update/release-key.pem` (fingerprint ending `ACEDEAE0`). The signed text names this tag, the commit, and in its message exactly one line `tree <id>` with the commit's tree; the tag object rebuilt from it has the sha the ref points at. The signature must carry the time it was made, not more than five minutes ahead of the server's clock, must not have expired, and must have no critical part this check does not understand. GitHub must call the signature verified as well, but its word alone is not enough: a stolen account could add a key there.
- The commit is on `main`: it is main's head or behind it, compared by sha. A tag named `main` refuses every release, since it could stand in for the branch.
- The tarball holds only plain files and folders inside the release (no links, devices, absolute paths or `..`, and no name Windows could read as another one: a `~` followed by a digit, as in the short name `ENV~1`, or a dot or space at the end), stays under 30 MB packed, 150 MB unpacked and 3,000 entries, and its git tree id, worked out on the server, is the one in the signed tag. So the files that are installed are the ones you signed, whatever GitHub's API says about them.
- `package.json` in it carries the tag's version.
- `npm audit` finds no high or critical advisory. A registry that does not answer refuses the release too; it is tried again at the next start.
- The disk has room for it (see step 4 above); otherwise it is tried again at the next start.

### Never touched

`.env` and every other `.env*` file, `gallery/` and the `GALLERY_DIR` folder when it is inside the site folder (all compared without regard to case, so `.ENV` counts as `.env`), `.update/` itself, and any file that neither the old nor the new release lists.

### Going back

Going back only copies and renames: the old files come back from `.update/previous/`, and `node_modules` and `.next` from `.update/previous-node_modules` and `.update/previous-.next`. It needs no network and no build. If they cannot come back, the start builds the old version instead.

- **A build that ran and failed:** the release's own fault, so the tag is marked failed and skipped from then on. To try it again, remove it from `"failed"` in `.update/state.json` and restart.
- **npm ci failing, a build killed (memory, the time limit), a network error during the build, a kill halfway (a restart, a crash, the container stopping):** the cause may pass, so the tag is held for six hours and tried again at the first start after that. The third time it goes back it is marked failed. The count only starts again once a release of that tag has run its first 15 minutes without going back.
- **A crash loop within 15 minutes of an install:** counting the install's own start and every later start that comes within three minutes of the start before it, the third puts the old version back, held the same way. Starts further apart, such as restarts from the panel minutes after each other, are not counted, and neither is a start that follows a **Restart and update** from the admin (within five minutes of it, once per restart).

If going back itself fails (a full disk, a file that cannot be replaced), whether at the start of a run or right after a failed build, every start tries again first and installs and builds nothing until it works, and the admin shows the reason. The old `node_modules` and `.next` come back first, so the old build serves meanwhile; the old files stay in `.update/previous` until they are all back. Copies a kill left half made (`*.update-new`) are removed on the way. A `.update/previous` that is a link rather than a folder is never followed; going back then waits for you to put the folder right.

Two small limits are known. A kill at the very moment `node_modules` and `.next` are moved can make the next start rebuild the old release even though its build is still in place; that needs the network, and the start still runs the old release if it cannot. And in the 15 minutes after an install, an updater that fails to load has no saved copy to fall back to, so the crash-loop rollback waits for the next update; the site itself still starts.

### Once, by the owner

1. Install the first release that has the updater by hand (Unarchive, as before).
2. Change the startup line in the panel to the one above.
3. Make sure crash detection is on for the server, so Wings restarts the site after a crash. The admin's **Restart and update** depends on it (see below).
4. Allow the hidden `.update/` folder in the site folder. It holds the old files and the download (about 20 MB), and for 15 minutes after an install the old `node_modules` and `.next`. Make sure the container's disk quota leaves room for about three copies of the site with `node_modules`.
5. On GitHub, add a ruleset for `v*` tags (only you may create, move or delete them), turn on immutable releases, and protect `main` against force pushes and deletion (the on-main check trusts main's history).
6. Keep `GITHUB_TOKEN` and the admin secrets in `.env`, not in the panel's variables: panel variables reach every package's install script during `npm ci`, `.env` values do not.

The first install by hand needs a release whose own tag has the tree line, because the first update reads the list of files to replace from it.

### Making a release

The version pull request, then on an up to date `main`:

```bash
git switch main && git pull --ff-only
git tag -s v2.2.0 -m v2.2.0 -m "tree $(git rev-parse 'HEAD^{tree}')"
git cat-file -p v2.2.0        # shows the tag, then "v2.2.0", then "tree <40 hex>", then the signature
git push origin v2.2.0
```

The same `git tag` line works in PowerShell. Then publish the release. The release tag check fails the tag if it is not signed with the release key, has no tree line or one that is not its commit's tree, or is not on main. The zip is optional.

- Never delete a signed tag or move it. A release you want to withdraw is replaced by a higher version: the updater cannot tell a withdrawn release from a current one, so a signed tag that comes back (anyone who has a copy of it can push it again) installs if it is the newest.
- The signing key is the anchor. It can only change in a release signed by the old key, which brings the new `release-key.pem`. A revoked key or signature is only noticed through GitHub's verified flag, which a stolen account can still set, so after a key leaks ship a release signed by a new key as soon as you can.
- Tag, commit and tree ids are SHA-1. A collision would need you to sign content someone else prepared, and GitHub refuses known collision patterns; this is noted, not guarded against.
- File names with `: ? * " < > |` or a backslash, a `~` followed by a digit, or a dot or space at the end are refused by the updater on every system, so a release with one never installs. Keep such names out of the repository.
- A release that turns a file into a folder of the same name, or a folder into a file, never installs: the swap refuses it and every start tries again. Rename instead.
- A build that fails for a reason that is not the release's own and does not name a network error (a full disk, for example) marks a good release failed. Free the space, remove the tag from `"failed"` in `.update/state.json` and restart.
- `.update/state.json` is trusted: the installed file list in it is what the next update deletes or replaces, so edit it only as this page says.

### Restart and update from the admin

The Security panel of the admin shows the version running, GitHub's latest release and whether it passes the checks above up to the download (version, signed tag with its tree line, on main; nothing is downloaded and npm audit is not run), and what the last start recorded in `.update/state.json`: the result, failed and held releases, and a "Needs attention" line when a start could not finish something by itself. The check runs at most every ten minutes and the page never waits more than a few seconds for it. GitHub is only asked when the site started through the startup line above, which the panel tells from a `lastCheck` in the state file written shortly before the process started.

**Restart and update** asks for the code from the authenticator app (the password when the second factor is off), then ends the process with exit code 75 once the answer is sent. Nothing else happens there: the startup line runs again, and `scripts/update.mjs` installs whatever passes every check, exactly as at any other start. The request names no version, address or file, so a stolen session can at most take the site down for a few minutes; it cannot choose what runs. One restart per ten minutes is allowed, recorded in `.update/restart.json` so it holds across the restart. Each one logs an `admin.update-restart` line.

The site only comes back if Wings starts it again:

- **Crash detection must be on** for the server in the panel. Wings treats any exit code other than 0 as a crash, so 75 counts; with crash detection off the site stays stopped until you press Start.
- Wings sets no number of restarts. It restarts after every crash unless the previous crash was less than 60 seconds earlier (`crash_detection.timeout` in the node's Wings `config.yml`, 60 by default); then it leaves the server stopped. Restarts from the admin are at least ten minutes apart, but a new release that crashes at once twice in a row is: Wings then stops trying. Press Start in the panel within 15 minutes of the install: when that start crashes too and Wings restarts it within three minutes, the old version comes back.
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
2. After it merges and CI is green, tag that commit `v<version>` with a signed tag that carries its tree, as in [Making a release](#making-a-release), and push the tag. A workflow fails the tag if it does not match the version or does not pass the updater's own checks.
3. Publish a GitHub Release titled with the tag alone. Its body is the list of changes, any manual deploy steps and the rollback steps.

## Repository settings

Turn on Dependabot alerts, secret scanning with push protection, and code scanning (the CodeQL workflow provides the results, so leave default setup off). The weekly SEO check reads an optional `PSI_API_KEY` secret to add PageSpeed field data.
