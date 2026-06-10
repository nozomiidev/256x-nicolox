# Asset Licenses

The app code is MIT. Bundled third-party assets are not relicensed as MIT.

## Accepted Bundled Assets

### Lowpoly Shii Professor

- Author/shop: cre / シーレの電子置場
- Source: https://booth.pm/en/items/3817645
- Runtime file: `public/assets/avatars/lowpoly-shii-professor.vrm`
- Source package included: VRM, FBX, Blender, UnityPackage, texture.
- Page summary observed on 2026-06-10: the BOOTH text says modification, redistribution, VRChat public upload, use by everyone, and pedestal use are free.
- Runtime changes: no format conversion; origin/scale/collision/nameplate/bubble/fallback emotes are applied in code.

### Private-Development 256fes Avatar Samples

These samples are bundled in this workspace to validate the product against real 256fes community assets and multiple source formats. They should be reviewed, removed, gitignored, or explicitly cleared with the authors before a public production release.

| id | author/shop | source | runtime files | observed notes |
| --- | --- | --- | --- | --- |
| `tatsunoko-256` | fumi2kick booth | https://booth.pm/ja/items/3639199 | `public/assets/avatars/tatsunoko-256/tatsu_256.vrm` | Free BOOTH download; page says 2022 256fes and supplies VRM/UnityPackage. |
| `shiboinu-256` | sasappetito Paws | https://booth.pm/ja/items/5501500 | `public/assets/avatars/shiboinu-256/SHIBOINU.fbx`, textures | Free BOOTH download; page says 256fes dog model and includes VN3 PDF. |
| `annie-256` | POYOFARM / Pocobits | https://booth.pm/ja/items/5791280 | `public/assets/avatars/annie-256/annie.vrm` | Free BOOTH download; page describes a #256fes 256-poly/256-texture avatar and links VN3 terms. |
| `uo-170` | konsome3D | https://booth.pm/ja/items/3665179 | `public/assets/avatars/uo-170/uo_avatar.fbx`, `立方体.png` | UnityPackage-only download restored to FBX and texture; page says 170 polygons for 2022 #256fes. |
| `friet-256` | だいどころ | https://booth.pm/ja/items/3775741 | `public/assets/avatars/friet-256/friet256.fbx`, `tex.png` | Free BOOTH download; UnityPackage/Blend sources unpacked to skinned FBX. |
| `onebu-256` | だいどころ | https://booth.pm/ja/items/2772871 | `public/assets/avatars/onebu-256/oneb256.fbx`, `tex_o.png` | Free BOOTH download; page describes a 2020 256fes VRChat avatar and notes VN3 update. |
| `arona-256` | 苺ラボ3D | https://booth.pm/ja/items/5367812 | `public/assets/avatars/arona-256/arona-256.vrm` | Free BOOTH download; page lists 256fes/VRM support. Character/IP review required. |

Runtime changes for these samples are format-preserving where possible: direct VRM/FBX loading, UnityPackage extraction, missing texture restoration, mesh-only bounds normalization, nameplate/bubble/collision setup, rig diagnostics, procedural emotes, and keyframe motion playback.

### Basic Figure 241 Tris

- Author: Shika Ava
- Source: https://shikasketchbook.itch.io/241trisfor256fes
- Runtime file: `public/assets/avatars/shika-figure-241.glb`
- Source summary observed on 2026-06-10: free download; page text allows edit/use.
- Runtime changes: OBJ converted to GLB; runtime flat material and normalization applied.

### Basic Mesh 186 Tris

- Author: Shika Ava
- Source: https://shikasketchbook.itch.io/basic-mesg-186tris-for-256fes
- Runtime file: `public/assets/avatars/shika-mesh-186.glb`
- Source summary observed on 2026-06-10: free download; page/devlog text allows edit/add/use.
- Runtime changes: OBJ converted to GLB; runtime flat material and normalization applied.

### Free LP Fishbowl

- Author: SkywolfGameStudios
- Source: https://skywolfgamestudios.itch.io/lpfishbowl
- Runtime file: `public/assets/props/fishbowl/scene.gltf`
- Source summary observed on 2026-06-10: free download, credit requested in game/project credits.
- Runtime changes: copied supplied glTF/bin/textures, scaled and positioned in world manifest.

## Machine-Readable Ledger

See `public/assets/licenses/assets.json` for generated files, source files, conversion notes, and redistribution notes.
