# 256x Nicolox

Static GitHub Pages-ready MVP for a Roblox-like 256fes web plaza. It runs fully in the browser: Three.js rendering, real low-poly avatar assets, procedural emotes, chat, manual WebRTC signaling, and a small synced interaction game.

## What Works

- 3D plaza with camera follow, WASD/arrow movement, jump, bounds, walkable static-box collision, landing feedback, touch controls, and click interactions.
- Real bundled 256fes/low-poly assets:
  - `Lowpoly Shii Professor` VRM from BOOTH, used as the default avatar.
  - `Tatsunoko-256` VRM from BOOTH.
  - `Shiboinu 256` FBX mascot from BOOTH.
  - `Annie 256` VRM from BOOTH.
  - `UO 170` FBX restored from a BOOTH UnityPackage, including its referenced texture.
  - `Friet 256` FBX restored from BOOTH UnityPackage/Blend sources.
  - `Onebu 256` FBX restored from BOOTH UnityPackage/Blend sources, including its referenced texture.
  - `Arona 256` VRM from BOOTH, with mesh-only bounds repair for VRM helper nodes.
  - `Basic figure 241 tris` GLB converted from OBJ.
  - `Basic mesh 186 tris` GLB converted from OBJ.
  - `Free LP Fishbowl` glTF prop.
- Avatar selection, local GLB/glTF/VRM/FBX drag-and-drop, BOOTH-style ZIP pack import, nameplate, chat log, overhead bubbles, player list, score, debug stats.
- Six built-in keyframe emotes for every model: wave, clap, jump, sit, dance, point. Bone-rigged avatars use keyed head/spine/arm/leg poses; static avatars use root motion fallback.
- Runtime locomotion motion layer for walk, run, jump arc, and landing settle: the same editable Motion JSON templates used in Make are sampled during real movement, blended under emotes/embedded clips, direction-aware for forward/strafe/turn intent, and surfaced in the Rig tab.
- Rig tab with humanoid bone mapping, manual retarget overrides, skeleton, rig-axis, and skin-weight heatmap overlays, procedural bone animation tuning, velocity/yaw/emote secondary-motion follow-through, gait controls for stride/knee/foot/hip/body lean, skinning/weight diagnostics, material mode and texture diagnostics, expression morph diagnostics, animation clip semantic mapping, embedded-clip Preview/Loop/Auto workbench, embedded clip-to-Make baking, and per-avatar local rig preset save/reset/export.
- Make tab for keyframe-style motion authoring: load editable versions of the six built-in emotes and locomotion templates for walk, run, jump arc, landing, and 180-degree turn, import BVH motion assets through Three.js `BVHLoader`, import GLB/glTF/VRM/FBX/ZIP animation assets and bake embedded clips through a generic humanoid retarget map, keep multi-clip imports in a session shelf with Play/Load/Macro/Delete actions, start from reusable XYZ pose presets, polish sparse motions with additive arcs/counter-motion, generate arm/leg IK Assist reach poses with a 3D target overlay, key held-item action poses, capture root position, facing, center-of-mass bounce, scale, current rig tuning, sparse humanoid XYZ pose masks, live runtime skeleton poses and short Live Take recordings, per-key interpolation curves, per-motion fade in/out envelopes, and per-key FX/bubble markers into a reusable JSON motion, mirror/reset poses, select/load/update/duplicate/remove keyframes, snap or nudge selected keys on an FPS frame grid, bake the current motion into budget-aware dense editable grid keys, undo/redo draft edits, inspect a dope-sheet key timeline, scrub a timeline preview, show 3D root/path and onion-skin pose overlays, inspect frame/channel/network budgets, save/play/load/delete local motion library entries, turn a saved motion into an Action Macro draft, paste/import motion JSON, preview locally, and sync over P2P as an emote payload.
- Held item attachments for hand bones or static fallback avatars, with localStorage persistence and P2P state sync.
- Lightweight VFX for emotes, authored motions, motion-strength trails/impacts, footstep contacts, coin pickup, synced switch changes, proximity triggers, and equipment changes.
- Morph-target expression animation for avatars that expose compatible targets: automatic blink, chat mouth motion, and emote-driven joy/surprise/anger reactions.
- Action Macro workflow that packages the current motion draft with VFX, held item changes, optional overhead bubble text, and optional manifest world actions, then copies/loads JSON packages, saves/runs/loads/deletes macros locally, and syncs execution over P2P.
- Manifest-authored world objects for walkable/static or moving collision, click/proximity actions, VFX, synced color-cycle game events, a moving platform, and a data-driven jump pad that launches the local player while syncing effects over P2P.
- Static P2P: Host offer, Guest answer, Apply answer. No server, database, secrets, or runtime build service.
- Synced message types for hello/join/leave/state/transform/chat/emote/action/interaction/gameEvent/ping/pong, with RTT shown in Debug.
- PWA manifest and production Service Worker for static-core caching after first load.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

Build:

```bash
npm run validate:assets
npm run build
npm run preview
```

`npm run check` runs asset validation, locomotion motion smoke validation, and the production build.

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

## Verification

See `docs/verification.md` for the latest local build, production preview, browser, and two-tab P2P smoke checks.

## Changelog

See `CHANGELOG.md` for the v0.2.0 release notes.

## Add Assets

For quick local testing, drag a `.glb`, `.gltf`, `.vrm`, `.fbx`, or `.zip` onto the avatar drop zone. ZIP imports are session-only: the browser scans for the best supported model file, patches relative glTF resources to object URLs, resolves FBX texture references by path/basename, enforces zip entry/extracted-size budgets, and does not persist or redistribute the dropped files.

For bundled assets, add runtime files under:

- `public/assets/avatars`
- `public/assets/worlds`
- `public/assets/props`
- `public/assets/textures`

Register them in:

- `public/manifest/avatars.json`
- `public/manifest/worlds.json`
- `public/manifest/emotes.json`

Avatar entries are data-driven and support `id`, `name`, `format`, `url`, `author`, `license`, `source`, offsets, scale, capabilities, emotes, polycount, texture size, files, conversion notes, and redistribution notes.

Each avatar can also carry a `rig` block:

```json
{
  "rig": {
    "profile": "relaxed",
    "tuning": {
      "armDrop": 1,
      "armX": 0.15,
      "armY": 0.95,
      "armZ": 0.45,
      "walkSwing": 1,
      "walkStride": 1,
      "kneeLift": 1,
      "footRoll": 1,
      "hipBounce": 1,
      "bodyLean": 1,
      "idle": 1
    },
    "boneAliases": {
      "leftUpperArm": [["upperarm", "left"]]
    },
    "boneMap": {
      "rightHand": "J_Bip_R_Hand"
    }
  }
}
```

`boneAliases` improves auto-detection by adding search terms. `boneMap` is an explicit retarget override from a normalized humanoid slot to an actual runtime bone name. `expressions.aliases` can add per-avatar morph target search terms for blink, joy, surprise, anger, sorrow, and mouth shapes. The Rig tab exposes the same map as editable selects, can save per-avatar overrides to localStorage, and can copy JSON that can later be folded back into the manifest.

## Make Motions

The Make tab is a lightweight in-browser motion workbench. Motion Templates load editable copies of the built-in wave, clap, jump, sit, dance, and point motions into the current draft, plus locomotion templates from `src/emotes/locomotionMotions.js` for walk loop, run loop, jump arc, landing settle, and 180-degree turn. Those locomotion templates carry root translation, center-of-mass bounce, sparse humanoid pose masks, tuning, loop flags, and FX markers as ordinary Motion JSON, so movement/action blocking can be remixed instead of rebuilt from zero. `.bvh` motion files can be imported locally; `BVHLoader` parses the skeleton, maps common BVH bone names to the 15-slot humanoid pose schema, subtracts the first frame as rest pose, scales root motion to avatar space, and stores the result as ordinary editable motion keys. Local `.glb`, `.gltf`, `.vrm`, `.fbx`, and `.zip` animation assets can also be imported; the loader extracts embedded clips, scores clips with bone quaternion tracks, maps common Mixamo/VRM/FBX-style names into the same 15 humanoid slots, rescales large root-position units, and routes the result through the normal P2P budget fitter. ZIP packs reuse the same glTF resource patching and FBX texture/path resolution as local avatar ZIP import, but the source files stay session-local. Usable clips from a multi-clip asset are kept in the Imported Clips session shelf, where each converted clip can be played, loaded into the editor, turned into an Action Macro draft, or removed without persisting or redistributing the source file. Set a duration, fade in/out envelope, frame time, FPS frame grid, and interpolation curve, apply a pose preset, adjust root offsets/turn/scale, tune the Rig sliders, set keyed XYZ bone pose controls for hips, spine, head, upper/lower arms, hands, upper/lower legs, and feet, then capture frames. IK Assist turns simple limb target sliders into keyed upper/lower/end-bone FK rotations for reach, hold, point, foot plant, and kick blocking, while still storing ordinary `pose` and `poseMask` data. Its target marker is drawn in the same avatar-local 3D editor overlay as path and onion-skin previews, so the intended hand or foot direction is visible before a key is committed. `Live key` reads the selected avatar's current runtime skeleton pose by comparing mapped bones against rest pose, so procedural emotes, locomotion, and future embedded clip previews can be converted into editable keyframes without leaving the browser. `Live take` records a short FPS-grid pass into editable keys; if the active avatar or imported format cannot expose nonzero runtime bones, it falls back to the same normalized motion sampler used by playback so template and imported drafts still produce bone-rich editable takes. Rigged imported clips can also be baked from the Rig tab: `ClipMotionBaker` samples quaternion and hips-position tracks, resolves them through the current humanoid retarget map, converts them to rest-relative XYZ pose keys, and sends the result through the same P2P budget fitter. Pose tools can mirror left/right limbs or reset all keyed rotations before capture. Pose Mask controls can infer changed bones, key every humanoid slot, or clear explicit slots, which lets an author deliberately key a limb back to zero without freezing unrelated idle/walk bones. Captured keys can be loaded back into the editor, updated in place, duplicated to a nearby open time, removed, snapped to the grid, nudged one frame backward/forward, or baked into the densest evenly sampled frame-grid keys that stay within the current P2P action budget while preserving event markers. Undo/Redo keeps a 32-step local history of draft mutations, including frame edits, template loads, JSON imports, reset, baking, clip baking, BVH imports, imported animation-asset clips, and motion metadata changes, and it also supports `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z`, and `Ctrl/Cmd+Y` while the Make tab is active and text entry is not focused. Exported motion JSON remains history-free and compact. The dope-sheet strip shows all keys on the motion duration, highlights the selected key, scales key markers by keyed-bone density, marks event keys, and can load a key by click. Curves are stored per key and currently support `smooth`, `linear`, `ease-in`, `ease-out`, `hold`, and `snap`, while the per-motion transition envelope blends root motion, sparse bone pose masks, and tuning into and out of the current locomotion/idle pose. A frame can also carry an FX marker and optional bubble text; markers fire once when playback crosses that key and are preserved through P2P motion/action payloads, including explicit `trail` and `impact` markers for hand-authored action accents. The timeline preview slider can scrub a single sampled pose before committing a key, `3D path preview` draws the sampled root trajectory, key markers, facing ticks, and current cursor around the local avatar, and `Onion skin poses` draws lightweight stick-pose ghosts for all authored keys plus the current timeline sample. The Motion Budget panel estimates frame density, active pose channels, transition envelope, marker count, compact JSON size, and the DataChannel action payload budget before a motion is saved or synced. `Play motion` previews the interpolated motion on the current avatar and sends the same compact keyframe JSON to connected peers. `Copy JSON` exports the draft, and `Load motion JSON` imports a pasted draft back through the same normalizer for later use as a packaged emote or marketplace asset.

`Motion Polish` can resample the current draft into a budget-aware denser key set and add additive body arcs: root bounce, counter-twist, spine/head follow-through, arm drag, and small leg counter-motion. Presets are defined in `src/emotes/MotionPolish.js` and keep the result as ordinary motion JSON, so polished motions still work with Undo/Redo, Motion Budget, Action Macros, P2P playback, and runtime motion trail/impact VFX.

`Item pose key` applies a data-driven preset from `src/emotes/HeldItemPoses.js` for the selected held item, equips the item locally, writes matching IK/root/body pose values, sets the current frame FX/bubble marker, updates the selected key, and prepares the Action Macro fields. `Item action clip` loads a short multi-key authored clip for coin show, wand cast, tile present, or rig brush, including anticipation, action, follow-through, and a masked neutral return key. This keeps prop actions on the same compact motion schema as ordinary emotes while making held-object actions less static.

`Save motion to library` stores up to 12 local motion drafts in localStorage. Library entries can be played immediately without replacing the current draft, loaded back into the editor, deleted, or sent into the Action Macro form as a packaged action candidate, which gives a small but real workflow for iterating on custom actions before promoting them into `public/manifest/emotes.json`.

Standard emote buttons now use built-in keyframe motions from `src/emotes/builtinMotions.js`, so each baseline emote has different root motion and bone poses even when the model ships no animation clips. Motion frames store a sparse `poseMask`, so a wave can key the head and right arm without freezing the walk cycle or idle breathing on unkeyed bones. When a future GLB/glTF/FBX asset includes animation clips, `ClipAnimationController` maps clip names to idle/walk/wave/clap/jump/sit/dance/point semantics and lets those clips drive bones without being overwritten by the procedural rig layer. The Rig tab Clip workbench can manually preview a one-shot clip, loop a clip for inspection, return to automatic idle/walk clip selection, or bake a clip into the Make tab when bone quaternion tracks are available.

The Action Macro section turns the current motion draft into a reusable action package: motion, effect kind, optional held item, optional overhead bubble, and optional manifest world target/action. Macro effects use the same normalized list as motion key markers, including explicit `trail` and `impact` accents. World actions are resolved from the current world manifest and can trigger targets such as the synced switch, color pad, moving-platform message, coins, or jump pad; only the local runner applies physics while ordinary `gameEvent`/`interaction` messages synchronize state and VFX to peers. `Copy JSON` exports a `256x.actionMacro` package, and `Load JSON` accepts either that wrapper or a raw normalized action payload, stores it in the local macro library, and restores its motion/form fields into the editor. Running a macro executes it locally and sends a sanitized `action` message to connected peers; saving keeps up to 16 local macros in localStorage for iteration.

## Asset Repair Workflows

Some community assets need format cleanup before they behave cleanly in current Three.js. `npm run assets:repair-gltf-pbr` converts the bundled fishbowl prop from the legacy `KHR_materials_pbrSpecularGlossiness` material extension to standard glTF `pbrMetallicRoughness`.

## Architecture

`src/core/App.js` wires small replaceable managers:

- `rendering`: Three.js scene, camera, labels, interaction raycasts.
- `rendering/EffectsManager`: transient low-cost VFX for actions, motion-strength trails/impacts, footstep contacts, and world events.
- `rendering/MotionPathPreview`: low-cost sampled root trajectory, IK target markers, and onion-skin stick-pose overlay for the in-browser motion editor.
- `assets`: manifest registry, GLB/glTF/VRM loader, local D&D import.
- `avatars`: player avatar instances, held item attachments, rig presets, editable humanoid retarget maps, skeleton/local-axis rig overlays, 3D skin-weight heatmaps, foot-contact stabilization, runtime locomotion motion sampling, skinning diagnostics, material mode and texture diagnostics, morph-target expression mapping, animation clip semantic mapping, manual embedded-clip preview, embedded clip baking, local animation-asset clip import, and fallback procedural emotes.
- `avatars/SecondaryMotionController`: a small additive animation layer that samples velocity, yaw, vertical root motion, airborne state, and active emote weight, then adds follow-through to mapped humanoid bones after the main procedural or authored motion pass.
- `emotes`: built-in keyframe emote motions, BVH motion import, IK Assist, Motion Polish, held-item pose generation, compact JSON keyframe motion drafts, FX markers, and budget diagnostics for UGC-style actions.
- `network`: manual WebRTC signaling and message validation.
- `chat`: sanitized chat log and bubbles.
- `game`: synced switch, coins, prop inspection, proximity trigger, local Action Macro storage, macro-triggered world actions, and manifest-authored world object actions including color-cycle pads, moving platforms, and jump pads.
- `physics`: lightweight movement, gravity, jump, launch impulses, bounds, moving/static boxes with walkable top surfaces, carried grounded players, and side push-out.
- `ui`: DOM HUD with no backend dependencies.

## Known Constraints

- WebRTC is one manual connection flow at a time. The host can be extended to create additional offers for multiple peers.
- TURN is not bundled. Corporate/mobile NATs may fail without a configured TURN provider.
- Several BOOTH avatars are bundled as private-development samples so the runtime can be tested against real 256fes assets. Recheck permissions, obtain author approval, or remove/gitignore them before a public production release.
- The Service Worker registers only in production builds and caches same-origin GET assets.
- Chunk size is intentionally accepted for MVP; future work should code-split VRM/QR/debug panels.

## License

Code is MIT. Third-party assets keep their own terms; see `public/assets/licenses/assets.json` and `docs/licenses.md`.
