# Assets

Runtime assets are loaded from static manifests under `public/manifest`.

## Bundled Samples

| id | role | source format | runtime format | notes |
| --- | --- | --- | --- | --- |
| `lowpoly-shii-professor` | default avatar | BOOTH zip | VRM | Real 256fes avatar. Used directly, with runtime scale/origin/collision/nameplate/fallback emotes. |
| `tatsunoko-256` | avatar | BOOTH zip | VRM | Real 2022 256fes avatar. Used directly with runtime rig normalization and procedural emotes. |
| `shiboinu-256` | mascot avatar | BOOTH zip | FBX | 256fes dog sample. FBX is loaded directly; the texture is duplicated to satisfy the internal FBX reference. |
| `shika-figure-241` | avatar | OBJ/PNG | GLB | Converted with `obj2gltf`; missing MTL is replaced by a flat runtime material. |
| `shika-mesh-186` | avatar | OBJ/PNG | GLB | Converted with `obj2gltf`; used as a tiny 256fes-style body sample. |
| `fishbowl` | prop | glTF zip | glTF | Inspectable plaza prop with 256x256 textures. |

## Add An Avatar

1. Put `.glb`, `.gltf`, `.vrm`, or `.fbx` in `public/assets/avatars`.
2. Add a record to `public/manifest/avatars.json`.
3. Set `scale`, `rotationOffset`, and `positionOffset` until the avatar stands on the floor at roughly 1.45m runtime height.
4. Include at least `wave`, `clap`, `jump`, `sit`, `dance`, and `point` in `emotes`. The runtime fallback works even without model animation clips.
5. Add an optional `rig` block with a pose `profile`, `tuning`, and `boneAliases` when the model uses non-standard bone names.

## Runtime Local Import

Users can drag a local `.glb`, `.gltf`, `.vrm`, or `.fbx` into the HUD. The file becomes a temporary object URL and is not uploaded, persisted, or redistributed.

## Rigging And Skinning

The Rig tab inspects the selected local avatar and shows:

- detected bone count and humanoid bone map
- skinned mesh count, vertex count, texture sizes, and skin weight statistics
- loaded animation clips when present
- a skeleton overlay for visual debugging
- pose/tuning sliders for procedural animation

Per-avatar tuning can be saved to localStorage, reset to the manifest default, or copied as JSON. This keeps MVP iteration fast while preserving a clean path to move good presets back into `public/manifest/avatars.json`.

## Motion Authoring

The Make tab stores a compact local motion draft under `localStorage`. A motion contains:

- `duration` and `loop`
- up to 16 frames
- root translation, rotation, and scale per frame
- the current rig profile and tuning per frame

Playback interpolates these frames and applies them through the same avatar/emote path used by networked actions. This keeps authored motions small enough for WebRTC DataChannel sync and gives bone-rigged and static fallback avatars a shared action format.

## Size Budget

The default UI accepts local runtime files up to 8MB. Keep production avatar samples much smaller when possible, and prefer low-poly geometry, 256x256 textures, simple materials, and GLB/VRM.
