# 256x Nicolox

Static GitHub Pages-ready MVP for a Roblox-like 256fes web plaza. It runs fully in the browser: Three.js rendering, real low-poly avatar assets, procedural emotes, chat, manual WebRTC signaling, and a small synced interaction game.

## What Works

- 3D plaza with camera follow, WASD/arrow movement, jump, bounds, simple collision, touch controls, and click interactions.
- Real bundled 256fes/low-poly assets:
  - `Lowpoly Shii Professor` VRM from BOOTH, used as the default avatar.
  - `Basic figure 241 tris` GLB converted from OBJ.
  - `Basic mesh 186 tris` GLB converted from OBJ.
  - `Free LP Fishbowl` glTF prop.
- Avatar selection, local GLB/glTF/VRM drag-and-drop, nameplate, chat log, overhead bubbles, player list, score, debug stats.
- Six fallback emotes for every model: wave, clap, jump, sit, dance, point.
- Static P2P: Host offer, Guest answer, Apply answer. No server, database, secrets, or runtime build service.
- Synced message types for hello/join/leave/state/transform/chat/emote/interaction/gameEvent.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

Build:

```bash
npm run build
npm run preview
```

## P2P Manual Signaling

1. Host opens the app and clicks `Host offer`.
2. Host copies `Local signal` to Guest.
3. Guest pastes it into `Remote signal` and clicks `Guest answer`.
4. Guest copies their `Local signal` back to Host.
5. Host pastes it into `Remote signal` and clicks `Apply answer`.

After connection, movement, chat, bubbles, emotes, coin pickup, and switch/game events sync over WebRTC DataChannel. Some networks require TURN; this MVP only ships public STUN and reports ICE failure in the UI.

## GitHub Pages

This repo includes `.github/workflows/pages.yml`. Push to `main`, enable Pages from GitHub Actions, and it will publish `dist/`.

For project pages under a subpath, the Vite config uses relative `base: './'` by default. You can override with:

```bash
BASE_PATH=/repo-name/ npm run build
```

## Add Assets

Add runtime files under:

- `public/assets/avatars`
- `public/assets/worlds`
- `public/assets/props`
- `public/assets/textures`

Register them in:

- `public/manifest/avatars.json`
- `public/manifest/worlds.json`
- `public/manifest/emotes.json`

Avatar entries are data-driven and support `id`, `name`, `format`, `url`, `author`, `license`, `source`, offsets, scale, capabilities, emotes, polycount, texture size, files, conversion notes, and redistribution notes.

## Architecture

`src/core/App.js` wires small replaceable managers:

- `rendering`: Three.js scene, camera, labels, interaction raycasts.
- `assets`: manifest registry, GLB/glTF/VRM loader, local D&D import.
- `avatars`: player avatar instances and fallback procedural emotes.
- `network`: manual WebRTC signaling and message validation.
- `chat`: sanitized chat log and bubbles.
- `game`: synced switch, coins, prop inspection, proximity trigger.
- `physics`: lightweight movement, gravity, jump, bounds, static boxes.
- `ui`: DOM HUD with no backend dependencies.

## Known Constraints

- WebRTC is one manual connection flow at a time. The host can be extended to create additional offers for multiple peers.
- TURN is not bundled. Corporate/mobile NATs may fail without a configured TURN provider.
- The fishbowl glTF logs a non-fatal `KHR_materials_pbrSpecularGlossiness` warning in Three.js.
- Chunk size is intentionally accepted for MVP; future work should code-split VRM/QR/debug panels.

## License

Code is MIT. Third-party assets keep their own terms; see `public/assets/licenses/assets.json` and `docs/licenses.md`.
