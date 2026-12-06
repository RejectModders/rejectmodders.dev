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
