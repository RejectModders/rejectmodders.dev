# Photos, Writing and the admin area

The Photos app (`/photos`) shows albums from a folder on the server, and the
Writing app (`/writing`) shows posts kept in the same folder. The admin area
(`/admin`) is where the owner signs in to manage them and a few settings
visitors see. It is off, and answers 404, until the server has a valid
configuration.

## 1. Make the password hash and session secret

On any machine with the repository:

```sh
npm run admin:hash
```

It asks for the password twice without showing it (at least 12 characters; a
long passphrase is best) and prints two lines:

```
ADMIN_PASSWORD_HASH=scrypt:32768:8:1:...
ADMIN_SESSION_SECRET=...
```

For a second factor, run `npm run admin:hash -- --totp` instead. It also
prints `ADMIN_TOTP_SECRET=...` and an `otpauth://` address to add to an
authenticator app. The sign in form then asks for the six digit code too.

Never commit these values. A `.env` file in the app folder works, and git ignores it.

## 2. Set the environment

Set these where the service gets its environment (a systemd unit's
`EnvironmentFile`, the hosting panel, a `.env` file in the app folder, or
similar):

| Variable | Value |
| --- | --- |
| `GALLERY_DIR` | Absolute path, for example `/srv/rejectmodders/gallery`, or `/home/container/gallery` inside the site folder. Created on the first save. Also set it for `npm run build` (section 9). |
| `ADMIN_PASSWORD_HASH` | From step 1. |
| `ADMIN_SESSION_SECRET` | From step 1. |
| `ADMIN_TOTP_SECRET` | Optional, from `--totp`. |
| `ADMIN_ORIGIN` | Optional. Defaults to `https://rejectmodders.dev`. Changes from any other origin are refused. |
| `ADMIN_CLIENT_IP_HEADER` | Optional. Defaults to `cf-connecting-ip`. See section 4. |

Run exactly one server process (no cluster mode, no second instance on the
same folder). Sessions, sign in limits and the order of writes to the photo
index are kept in that process's memory.

Restart the service. If a value is missing or weak the admin area stays off
and the log says which variable is wrong (never its value). Without
`GALLERY_DIR` the Photos app shows its empty state.

The folder must be writable by the service user only:

```sh
sudo mkdir -p /srv/rejectmodders/gallery
sudo chown www-data: /srv/rejectmodders/gallery
sudo chmod 700 /srv/rejectmodders/gallery
```

The folder may be anywhere that updates do not delete, including a subfolder of
the app folder (git ignores `gallery/` there). The app refuses the app folder
itself or one above it, and anything in `public`, `.next`, `node_modules` or
`.git`. If every release gets a folder of its own, keep the gallery outside
them.

## 3. Signing in

The way in is hidden for fun: tap the version number seven times in Settings,
About or About this computer, then choose Administrator, or type `sudo` in the
Terminal. You can also open `/admin` directly. The password is what protects
it.

A session lasts one hour. Sign out ends it. Restarting the service, or
changing `ADMIN_SESSION_SECRET`, signs out every session.

## 4. Behind Cloudflare and a reverse proxy

Sign in is limited per visitor address: five free tries, then a wait that
doubles after every failure (up to 15 minutes). After 100 failures in an hour
from everyone together, sign in slows down to one attempt every 30 seconds
for everyone until the hour has passed, so even an attacker with endless
addresses gets at most about 220 guesses an hour, while nobody can lock the
owner out: the longest wait is 30 seconds. The address comes from one header only,
`ADMIN_CLIENT_IP_HEADER`, which must be a header that your own edge
overwrites:

- **Cloudflare in front (default `cf-connecting-ip`).** Cloudflare replaces
  this header on every request, so visitors cannot forge it. That only holds
  if the server cannot be reached around Cloudflare: use a Cloudflare Tunnel
  with the app listening on `127.0.0.1`, or let the firewall accept ports 80
  and 443 only from Cloudflare's address ranges. Otherwise someone could send
  their own `CF-Connecting-IP` and pose as another address, including yours.
- **Your own proxy without Cloudflare.** Set `ADMIN_CLIENT_IP_HEADER=x-real-ip`
  and have the proxy overwrite it, for example in nginx
  `proxy_set_header X-Real-IP $remote_addr;`.
- `X-Forwarded-For` is refused: its first entries are whatever the client
  sent.

A request without a valid single address in the header shares one "unknown"
limit, so leaving it out never buys extra tries.

A good sign in also sets a second cookie, `__Host-rjos-device`, signed with
`ADMIN_SESSION_SECRET` and valid for 90 days. It does not sign you in. A
browser that has it gets its own limits (the same numbers, counted
separately), so a flood of failures from strangers never slows down a browser
you have used before. Changing `ADMIN_SESSION_SECRET` voids every one.

During a large attack the owner on a new browser waits at most 30 seconds
between tries, but an attacker who sends requests all the time can take most
of those slots. Then sign in from a browser you used before, or restart the
service (it clears the counts). Cloudflare Access (section 6) is the real
answer: it stops attackers before they reach the form at all.

`npm start` listens on `127.0.0.1` only, so the proxy or Tunnel must run on the
same machine and visitors can never reach the app around it.

## 5. Request body limits

The admin sends one photo per request, up to 20 MB each, and the server
refuses any upload request over 64 MB. Make sure nothing in front cuts
earlier:

- nginx: `client_max_body_size 25m;` in the `location /admin/` block (the
  default is 1 MB).
- Caddy: no limit by default; if you set `request_body { max_size }`, use at
  least 25MB.
- Cloudflare: 100 MB per request on Free and Pro, so 20 MB photos pass. A
  Tunnel has the same limit.

## 6. Cloudflare Access (recommended)

This is the strongest protection for the admin area: brute force and the
lockouts above both need the sign in form, and Access hides it. Add a Cloudflare Zero Trust
Access application for `rejectmodders.dev/admin` and
`rejectmodders.dev/admin/*` with a policy that allows only your email. Leave
`/media/*` and `/photos/*` public. Visitors then never reach the sign in form.

## 7. Backups

Everything lives in `GALLERY_DIR`: `index.json` (albums, names, captions,
covers, order), `photos/` (the images, already stripped of location and camera
data), `settings.json` (status, announcement, playlist) and `posts.json`
(posts and drafts). **Download a backup** in the admin's Security panel gives
all of these as one `.tar.gz`, streamed, which Windows File Explorer, macOS
and `tar -xzf` open. Only those files go in: anything else in the folder is
left out and links are not followed. On the server, back up the folder itself,
for example nightly:

```sh
tar -czf /backups/gallery-$(date +%F).tar.gz -C /srv/rejectmodders gallery
```

To restore, stop the service, put the folder back, and start it again.
Each JSON file is replaced in one step on every change, so a copy taken while
the site runs is consistent; a photo uploaded during the copy may be missing
from it.

## 8. Good to know

- Uploads accept JPEG, PNG, WebP and AVIF. Every photo is decoded and saved
  again as WebP, which removes EXIF, GPS location and other metadata. iPhone
  HEIC photos need converting to JPEG first.
- The caption is the photo's alt text: describe what is in it.
- Renaming an album keeps its address, so shared links keep working.
- Photo files have random names and are cached for a year by browsers and an
  hour by Cloudflare. To make a deleted photo disappear from Cloudflare at
  once, purge its `/media/...` address in the Cloudflare dashboard.
- Security events (sign in, failures, limits, refused requests) are logged as
  one JSON line each, without passwords, hashes, cookies or secrets. So are
  CSP reports (`csp.violation`, page, directive and blocked address, each cut
  to 200 characters).
- A sign in request or CSP report larger than a few KB, or one that has not
  arrived in full after 5 seconds, is dropped unread.

## 9. What the admin can change

- **Photos.** Albums, uploads, names, captions and order as above. **Make
  cover** picks the photo shown for an album in the list and on its share
  card (the first photo when none is chosen). **Move** sends a photo to another
  album; its address and file stay the same.
- **Status.** The "Open to opportunities" switch, an optional status line (120
  characters) and the "Right now" list (1 to 8 lines, 200 characters each).
  Home, About, Hire and the Terminal show them.
- **Announcement.** An optional message (280 characters) with an optional
  https link. Visitors see it once per browser session as a notification;
  changing the text shows it again. The switch turns it off without losing it.
- **Music.** Paste any `open.spotify.com` playlist address. Only the playlist
  id is kept; tracking parameters such as `?si=` are dropped. The name is shown
  in Music and on About. The page description in search results still names
  the original playlist.
- **Writing.** Posts start as drafts. Drafts are only ever shown in the admin.
  Publishing gives the post a page at `/writing/<slug>` with its own title,
  description and BlogPosting data (the share card is the site's default),
  adds it to the sitemap, and
  puts the Writing icon on the desktop while at least one post is published.
  The text is plain: a blank line starts a paragraph, a line starting with `#`
  or `##` is a heading, and https addresses (bare, or `[label](https://...)`)
  become links. Nothing in a post is ever treated as HTML. Renaming a post
  keeps its address.
- **Security.** The latest 50 sign in attempts since the server started: time
  (UTC), outcome and the client address the limiter uses. Never a password or
  code. Requests the limiter refuses are only logged, so a flood cannot push
  real attempts off the list. **Sign out everywhere** ends every session, this
  one included.
- **Updates** (in the Security panel). The version running, GitHub's latest
  release and whether it passes the updater's checks short of the download
  (checked at most every ten minutes; "Could not check" when GitHub does not
  answer within a few seconds), and the last start's record: the tag the
  updater installed, its last result, any failed tags, tags rolled back and
  held for a later try, and "Needs attention" when a start could not finish
  something by itself (going back, or a clean install that failed three
  times). A restart from here is not counted as a crash. **Restart and
  update** asks for your authenticator code again (your password when the
  second factor is off), with the same limits as sign in, and restarts the
  site so the startup line installs a release that passes. The site is down
  for a few minutes and every session ends. One restart per ten minutes.
  Crash detection must be on in the panel, or the site stays stopped; see
  "Restart and update from the admin" in docs/deployment.md. Without the
  updater's startup line the panel says so, and the button only restarts.

Every stored value is checked for type and length when it is saved and again
when it is read, so a hand edited file can only fall back to the defaults.
With nothing saved, every page reads exactly as the code in `content/` says.

### How pages pick up a change

Home, About, Hire, Music, Terminal and the desktop are prerendered by `next
build` and served from the server's cache, as before. A save in the admin
marks them stale (`revalidatePath`), and the next visit renders them again
with the new values, so a change shows at once. Photos and Writing pages read
the folder on every request.

Because the build renders those pages too, run it with `GALLERY_DIR` set to
the same folder, for example `GALLERY_DIR=/srv/rejectmodders/gallery npm run
build`. A build without it bakes in the defaults until the next save in the
admin. The server cache lives in `.next/`, so a running site keeps saved
changes across restarts.

If Cloudflare is set to cache HTML (a "Cache Everything" rule), purge it after
a change, or the old page stays until the rule's time runs out.
