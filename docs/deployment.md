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

## GitHub Pages With Actions

1. Push this repository to GitHub.
2. In repository settings, open `Pages`.
3. Set source to `GitHub Actions`.
4. Push to `main`. `.github/workflows/pages.yml` builds and deploys `dist/`.

No secrets are required.

## Subpath Builds

The default Vite base is `./`, so `dist/` works under most GitHub Pages project paths. If you want an explicit subpath:

```bash
BASE_PATH=/your-repo-name/ npm run build
```

## P2P Notes

The deployed app still needs no backend. WebRTC offer/answer is copied manually. Data sync runs over DataChannel after the peers connect. TURN is intentionally not bundled because it requires credentials; add a future `SignalingAdapter` or `iceServers` configuration if you need reliable NAT traversal.
