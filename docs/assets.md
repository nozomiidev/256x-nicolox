# Assets

Runtime assets are loaded from static manifests under `public/manifest`.

## Bundled Samples

| id | role | source format | runtime format | notes |
| --- | --- | --- | --- | --- |
| `lowpoly-shii-professor` | default avatar | BOOTH zip | VRM | Real 256fes avatar. Used directly, with runtime scale/origin/collision/nameplate/fallback emotes. |
| `shika-figure-241` | avatar | OBJ/PNG | GLB | Converted with `obj2gltf`; missing MTL is replaced by a flat runtime material. |
| `shika-mesh-186` | avatar | OBJ/PNG | GLB | Converted with `obj2gltf`; used as a tiny 256fes-style body sample. |
| `fishbowl` | prop | glTF zip | glTF | Inspectable plaza prop with 256x256 textures. |

## Add An Avatar

1. Put `.glb`, `.gltf`, or `.vrm` in `public/assets/avatars`.
2. Add a record to `public/manifest/avatars.json`.
3. Set `scale`, `rotationOffset`, and `positionOffset` until the avatar stands on the floor at roughly 1.45m runtime height.
4. Include at least `wave`, `clap`, `jump`, `sit`, `dance`, and `point` in `emotes`. The runtime fallback works even without model animation clips.

## Runtime Local Import

Users can drag a local `.glb`, `.gltf`, or `.vrm` into the HUD. The file becomes a temporary object URL and is not uploaded, persisted, or redistributed.

## Size Budget

The default UI accepts local runtime files up to 8MB. Keep production avatar samples much smaller when possible, and prefer low-poly geometry, 256x256 textures, simple materials, and GLB/VRM.
