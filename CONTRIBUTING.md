# Contributing

## Add yourself to the friends list

If we know each other, open a pull request that adds you to `content/friends.json`:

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

1. Fork the repository and create a branch, for example `feat/friend-yourname`.
2. Add your entry. Use only those seven fields: the build fails on anything else, so no email addresses or chat ids get published.
3. Links are public `https` addresses, or `null`. `github` is your profile, `https://github.com/your-username`. Keep `"isGF": false`.
4. With `"avatar": null` your GitHub picture is shown. For your own image, add a small square PNG, JPEG, GIF or WebP file (under 200 KB, lowercase name) to `public/friends/` and set `"avatar": "/friends/yourname.png"`.
5. Run `npm ci` and `npm run dev`, open http://localhost:3001/friends and check your card.
6. Open the pull request against `main`.

To change or remove your entry later, open another pull request or email liam@rejectmodders.dev.

## Fix or improve the site

Open an issue first for anything larger than a small fix.

- Branch names look like `fix/short-topic` or `feat/short-topic`.
- Commit messages follow Conventional Commits: `fix(terminal): keep the caret in view`.
- Run `npm run lint`, `npm run typecheck` and `npm run test:e2e` before opening the pull request, and say in it how you tested. Add screenshots for visible changes, desktop and phone, light and dark.
- Change facts in `content/` only, and update that record's `updated` date.
- Keep changes small. A new package needs a good reason, must be at least three days old, and must install without vulnerabilities or deprecation warnings.
- Everything must work with a keyboard and a finger, in both themes, and with reduced motion.
- In text, use plain punctuation: no long dashes or middle dots.

[docs/architecture.md](docs/architecture.md) explains where things live.
