# Deployment

## Local

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

## Production Build

```bash
npm run build
npm run preview
```

`dist/` is the deployable static app.

Production builds include `site.webmanifest`, the SVG app icon, and `sw.js`. The Service Worker registers only in production and caches same-origin GET assets after first load.

## GitHub Pages With Actions

1. Push this repository to GitHub.
2. In repository settings, open `Pages`.
3. Set source to `GitHub Actions`.
4. Push to `main`. `.github/workflows/pages.yml` builds and deploys `dist/`.

No secrets are required.

If you change static asset names or want to force clients to refresh cached runtime files, bump `CACHE_NAME` in `public/sw.js`.

Before publishing or pushing to a public repository, run:

```bash
npm run validate:public-safety
npm run validate:public-release
```

`validate:public-safety` checks for accidental email addresses, local user paths, non-localhost IPs, signed/private URL markers, common token shapes, private key blocks, and non-noreply Git author emails. `validate:public-release` intentionally fails while private-development BOOTH samples remain bundled. Remove those samples, obtain permission, or keep the Pages release restricted before enabling a production public Pages release.

## Repository Bootstrap

When GitHub CLI is available, this is the shortest path after creating or choosing a GitHub repository:

```bash
gh auth login
gh repo create OWNER/REPO --public --source . --remote origin --push
```

If you create the repository in the GitHub web UI instead:

```bash
git remote add origin https://github.com/OWNER/REPO.git
git push -u origin codex/256x-nicolox-productization
```

After reviewing third-party asset redistribution terms, merge or push the desired branch to `main` and enable Pages from GitHub Actions.

## Subpath Builds

The default Vite base is `./`, so `dist/` works under most GitHub Pages project paths. If you want an explicit subpath:

```bash
BASE_PATH=/your-repo-name/ npm run build
```

## P2P Notes

The deployed app still needs no backend. WebRTC offer/answer is copied manually. Data sync runs over DataChannel after the peers connect. TURN is intentionally not bundled because it requires credentials; add a future `SignalingAdapter` or `iceServers` configuration if you need reliable NAT traversal.
