# Assets

Runtime assets are loaded from static manifests under `public/manifest`.

## Bundled Samples

| id | role | source format | runtime format | notes |
| --- | --- | --- | --- | --- |
| `lowpoly-shii-professor` | default avatar | BOOTH zip | VRM | Real 256fes avatar. Used directly, with runtime scale/origin/collision/nameplate/fallback emotes. |
| `tatsunoko-256` | avatar | BOOTH zip | VRM | Real 2022 256fes avatar. Used directly with runtime rig normalization and procedural emotes. |
| `shiboinu-256` | mascot avatar | BOOTH zip | FBX | 256fes dog sample. FBX is loaded directly; the texture is duplicated to satisfy the internal FBX reference. |
| `annie-256` | avatar | BOOTH zip | VRM | Real #256fes 256-poly/256-texture avatar. Used directly with mesh bounds, rig diagnostics, and motion authoring. |
| `uo-170` | avatar | BOOTH UnityPackage | FBX | 170-poly #256fes sample. UnityPackage restored to FBX, thumbnail, and the FBX-referenced `立方体.png` texture. |
| `friet-256` | avatar | BOOTH zip/UnityPackage | FBX | 256fes skinned FBX with 40 morphs. Texture restored and validated in browser. |
| `onebu-256` | avatar | BOOTH zip/UnityPackage | FBX | 256fes skinned FBX. `tex_o.png` is bundled because the FBX material references that filename. |
| `arona-256` | avatar | BOOTH zip | VRM | 256fes VRM sample. Runtime mesh-only bounds avoid VRM SpringBone collider helper-node errors. |
| `shika-figure-241` | avatar | OBJ/PNG | GLB | Converted with `obj2gltf`; missing MTL is replaced by a flat runtime material. |
| `shika-mesh-186` | avatar | OBJ/PNG | GLB | Converted with `obj2gltf`; used as a tiny 256fes-style body sample. |
| `fishbowl` | prop | glTF zip | glTF | Inspectable plaza prop with 256x256 textures. Legacy SpecGloss materials were converted to standard PBR. |

The BOOTH samples marked as private-development samples are bundled so the current workspace can exercise real 256fes community assets across VRM, FBX, UnityPackage recovery, skinning, morph targets, and texture-reference repair. Recheck and either keep them private, obtain permission, or remove/gitignore them before any public production release.

## Add An Avatar

1. Put `.glb`, `.gltf`, `.vrm`, or `.fbx` in `public/assets/avatars`.
2. Add a record to `public/manifest/avatars.json`.
3. Set `scale`, `rotationOffset`, and `positionOffset` until the avatar stands on the floor at roughly 1.45m runtime height.
4. Include at least `wave`, `clap`, `jump`, `sit`, `dance`, and `point` in `emotes`. The runtime fallback works even without model animation clips.
5. Add an optional `rig` block with a pose `profile`, `tuning`, `boneAliases`, and explicit `boneMap` entries when the model uses non-standard bone names.
6. Add source, generated files, permission summary, and conversion notes to `public/assets/licenses/assets.json`.
7. Run `npm run validate:assets` before committing.
8. Before a public production release, run `npm run validate:public-release` and remove or clear any private-development samples it reports.

## Runtime Local Import

Users can drag a local `.glb`, `.gltf`, `.vrm`, or `.fbx` into the HUD. The file becomes a temporary object URL and is not uploaded, persisted, or redistributed.

## Rigging And Skinning

The Rig tab inspects the selected local avatar and shows:

- detected bone count and humanoid bone map
- skinned mesh count, vertex count, texture sizes, and skin weight statistics
- material mode, material type counts, texture sizes, transparency, flat-shading, and unlit diagnostics
- morph target count and semantic expression mapping when a model exposes blend shapes
- loaded animation clips when present
- idle/walk/emote semantic mapping for embedded animation clips
- a Clip workbench that can Preview, Loop, return embedded clips to Auto idle/walk control, or bake bone clips into editable Make motions
- skeleton and mapped local-axis overlays for visual debugging
- a skinned-mesh heatmap overlay for max skin-weight strength, weak weights, and zero-weight vertices
- a lightweight foot-contact stabilizer that keeps grounded renderable meshes from visually dipping below the floor during root and pose motion
- pose/tuning sliders for procedural animation, including stride, knee lift, foot roll, hip bounce, and body lean
- an editable retarget map that binds normalized humanoid slots to actual runtime bone names

Per-avatar tuning and manual bone maps can be saved to localStorage, reset to the manifest default, or copied as JSON. `boneAliases` is best for improving automatic detection across a family of similarly named models; `boneMap` is best when a concrete VRM/FBX/GLB sample needs an exact slot-to-bone override. This keeps MVP iteration fast while preserving a clean path to move good presets back into `public/manifest/avatars.json`.

Runtime normalization computes avatar bounds from renderable meshes only. This avoids VRM/Unity helper nodes such as SpringBone colliders while still giving skinned meshes, static meshes, and FBX imports stable floor alignment and display height.

`src/avatars/RigController.js` layers idle breathing, grounded locomotion, airborne bracing, emotes, and authored pose frames. The locomotion layer now drives opposite arm swing, upper/lower legs, feet, hip bounce, torso counter-sway, and head compensation from saved tuning values, so small 256fes rigs can be adjusted without editing source code.

`src/avatars/LocomotionMotionController.js` reuses the editable locomotion templates from `src/emotes/locomotionMotions.js` at runtime. Walk, run, jump arc, and landing settle motions are sampled into the same sparse `poseMask` frame schema used by authored emotes, velocity-smoothed, faded in/out across state changes, blended below active emotes and embedded skeletal clips, and reported in the Rig tab so the live movement layer can be inspected without opening the Make editor. The locomotion state now carries normalized forward, strafe, and turn intent through local movement, P2P `transform` messages, runtime motion metadata, and the procedural rig layer; side-step, reverse, and turning movement can therefore produce different torso, arm, and leg accents without changing the compact motion payload format.

`src/avatars/FootContactStabilizer.js` runs after emote/root motion and samples renderable mesh bounds in world space. While the avatar is grounded, it applies a damped upward visual correction only when the mesh lower bound would sink below the current floor plane; authored jumps, bounces, and airborne frames are left to the physics/emote layers. The Rig tab reports the current correction, mesh lower bound, and measured height so problematic scale/origin/motion combinations can be diagnosed without opening Blender.

The Rig tab can also render local XYZ axes on the mapped humanoid bones. These helpers are attached to the actual runtime bones, capped to the 15 normalized slots, hidden from avatar bounds, and disposed with the avatar so they are useful for retargeting and Blender/Unity-style orientation debugging without becoming part of the asset payload.

`src/avatars/SkinWeightOverlay.js` builds temporary skinned helper meshes that share the source skeleton and color vertices by normalized max skin-weight strength. Zero-weight vertices show as a warning color, weakly concentrated vertices show warmer colors, and confident single-bone or dominant weights trend toward green. The helpers are marked out of bounds, material, and skin-stat collection so enabling the overlay does not mutate the source avatar or inflate diagnostics.

`src/avatars/PlayerAvatar.js` emits local footstep contact events while grounded movement is active. `src/rendering/EffectsManager.js` turns those events into short-lived foot decals and dust particles, and the Debug tab reports active FX and footstep decal counts so locomotion feedback can be checked without profiling tools.

`src/avatars/MaterialController.js` preserves source material clones and can switch the selected avatar between Source, Flat PBR, Toon, Unlit, and Clay display modes at runtime. The Rig tab reports material count, material types, texture sizes, transparency, flat-shading, unlit count, and lightweight warnings such as oversized textures or unusually high material counts. The selected mode is stored per avatar in localStorage so 256fes samples can be inspected, normalized, or stylized without changing the source assets.

`src/avatars/ClipAnimationController.js` maps embedded animation clip names to idle, walk, and the six baseline emotes. If a clip has quaternion tracks, it is allowed to drive the skeleton and the procedural rig layer stops overwriting those bones. The Rig tab exposes the same clip list as a Clip workbench: Preview restarts a one-shot clip, Loop keeps the selected clip active for inspection, Auto returns control to idle/walk selection, and Make bakes quaternion/hips-position tracks through `src/avatars/ClipMotionBaker.js` into editable motion keys using the current humanoid retarget map. The current bundled 256fes samples expose no usable embedded clips in Three.js, so the default visible animation path is procedural rigging plus authored bone-pose motion frames.

`src/avatars/ExpressionController.js` maps VRM/FBX/glTF morph target names to semantic expressions such as blink, joy, surprise, anger, sorrow, mouth A, and mouth O. Chat bubbles trigger lightweight mouth motion, standard emotes drive matching reaction expressions, and models without morph targets safely no-op while still showing their detected status in the Rig tab.

The six baseline emotes are also defined as built-in keyframe motions in `src/emotes/builtinMotions.js`. Each one carries root motion plus keyed head, spine, arm, and leg poses, so wave, clap, jump, sit, dance, and point read differently on bone-rigged avatars while static meshes still receive whole-object root motion.

## Motion Authoring

The Make tab stores a compact local motion draft under `localStorage`. A motion contains:

- `duration` and `loop`
- per-motion `transition.fadeIn` and `transition.fadeOut`
- up to 16 frames
- root translation, rotation, and scale per frame
- keyed XYZ bone poses for hips, spine, head, upper/lower arms, hands, upper/lower legs, and feet
- Motion Polish additive root/body/limb arcs for turning sparse keys into more animated motion
- IK Assist generated upper/lower/end limb pose keys for reach, hold, point, foot plant, and kick blocking
- held-item pose and action-clip presets that combine equipment, IK target values, root/body pose patches, frame FX, Action Macro metadata, and masked neutral return keys
- sparse `poseMask` entries inferred from keyed bones or explicitly checked in the editor, so unedited limbs keep the current idle/walk layer while zeroed return poses can still be keyed
- a per-key interpolation mode: `smooth`, `linear`, `ease-in`, `ease-out`, `hold`, or `snap`
- a per-key event marker with `effect` and optional `bubble` text
- the current rig profile and tuning per frame

Motion Templates load editable copies of the six built-in emotes into the draft, keeping the same compact frame schema used for P2P playback. `src/emotes/locomotionMotions.js` adds editable locomotion starts for walk loop, run loop, jump arc, landing settle, and 180-degree turn; these templates include loop flags, root travel, center-of-mass bounce, sparse pose masks, tuning, interpolation, and FX markers as ordinary Motion JSON. Pose presets in `src/emotes/posePresets.js` provide reusable XYZ starting points for neutral, wave, crouch, point, dance, and sit poses. `src/emotes/MotionPolish.js` can resample the current draft and add additive root bounce, counter-twist, spine/head follow-through, arm drag, and small leg counter-motion while staying inside the same Motion Budget checks. `src/emotes/PoseIK.js` adds a lightweight two-bone IK Assist layer that converts reach/height/side/bend targets into ordinary FK pose keys for one arm or leg, so authored held-item, point, kick, and planted-foot poses still use the same compact motion payload. `src/emotes/HeldItemPoses.js` builds on that layer with equipment-specific authoring presets for coin, wand, tile, and brush actions; pressing `Item pose key` equips the item, applies IK/root/body pose values, sets the key event marker, updates the selected frame, and fills Action Macro metadata. `Item action clip` generates a short multi-key clip for the same held items, with anticipation, action/event, follow-through, and explicit masked neutral return frames, so prop actions can be animated without hand-authoring every key. The target is also sent to `MotionPathPreview` as a transient editor overlay, drawing origin/target markers and a line in avatar-local space without changing saved motion JSON. The Make tab exposes all XYZ channels for hips, spine, head, upper/lower arms, hands, upper/lower legs, and feet, plus mirror and reset helpers for faster left/right pose blocking. The Pose Mask editor can key only changed bones, all humanoid slots, or no explicit slots before a key is captured or updated. `Live key` samples the current local avatar by converting mapped runtime bone quaternions back to rest-relative XYZ rotations, then stores the visible root offset, pose mask, and rig tuning as a normal motion key. `Live take` records a short FPS-grid pass from runtime bones; when an avatar format or static fallback cannot expose active bones, it samples the current normalized draft instead so imported/template motions still become dense editable keys with the same P2P budget fitter. The Make tab can load a captured key back into the controls, update that selected key, duplicate it to a nearby open time, remove it, snap it to a persisted FPS frame grid, nudge it one frame backward/forward, or bake the current draft into the densest evenly sampled frame-grid keys that stay inside the P2P action budget. Bake keeps root motion, sparse pose masks, rig tuning, and nearest frame event markers, which gives imported or template motions a denser editable blocking pass without losing DataChannel viability. `MotionStudio` keeps a 32-step in-memory undo/redo stack for draft changes, and clears redo as soon as a new edit is recorded; the persisted motion draft and copied JSON stay normalized without editor history. A dope-sheet strip renders the full motion duration, selected key, event markers, and keyed-bone density so timing can be inspected before playback. Each key owns the outgoing interpolation curve into the next key, so authored motions can mix smooth arcs, linear timing, hold poses, and snap beats in the same compact format. Each normalized frame also carries a sparse `poseMask`; during sampling adjacent masks are unioned so keyed limbs can return to zero while unkeyed limbs keep idle, walk, airborne, or held-item base motion. Each motion also owns a fade in/out transition envelope; `EmoteController` applies that weight to root motion, masked bone poses, and rig tuning so authored actions blend into the current idle or locomotion layer instead of snapping. Event markers are also stored on keys and dispatched by `EmoteController` when playback crosses that key; `App` converts them into shared VFX and overhead bubbles without coupling the motion sampler to rendering internals. It can also scrub a timeline preview by sampling the current draft through the same normalized motion sampler used for playback, which makes frame-by-frame authoring practical without adding a separate animation engine.

`src/rendering/MotionPathPreview.js` visualizes that same sampled motion as a lightweight Three.js editor overlay. It draws the root path with instanced sample dots, keyframe markers, facing ticks, and a cursor for the current timeline time. It can also draw onion-skin stick-pose ghosts for every authored key and the current timeline sample, plus transient IK origin/target markers for the active IK Assist limb, making silhouette, center-of-mass, target direction, and limb arcs visible before playback. The overlay follows the local avatar transform, is stored as a local setting for path/onion layers, and is regenerated only when the draft, timeline cursor, or IK target changes.

Playback interpolates these frames and applies them through the same avatar/emote path used by networked actions. Motion JSON can be copied out or pasted back into the Make tab; imports are normalized to the same duration, frame, root, profile, pose-mask, and tuning limits before playback. `src/network/NetworkSchemas.js` preserves normalized `poseMask` and transition envelopes for P2P `emote` and `action` payloads so remote peers replay the same sparse animation blend. `src/emotes/MotionBudget.js` analyzes the normalized draft for frame density, active humanoid channels, compact JSON bytes, and estimated `emote`/`action` DataChannel message size. Imported embedded clips use the same normalized draft path after baking, so clip packs can be iterated, budgeted, saved, macro-wrapped, and synced without introducing a second animation payload format. The local motion library stores up to 12 drafts in localStorage so actions can be iterated, played without replacing the current draft, loaded, deleted, sent into the Action Macro form, and later promoted into packaged emotes. This keeps authored motions visible against WebRTC DataChannel limits and gives bone-rigged and static fallback avatars a shared action format.

## Action Macros

Action Macros package the current motion draft with an effect kind, held item choice, optional overhead bubble, and optional manifest world target/action. The UI can run a draft immediately, copy/load a `256x.actionMacro` JSON package, save it to localStorage, run a saved macro, load a saved macro back into the editor, copy a saved macro, or delete it. Execution uses the same avatar/emote path as authored motions and sends a sanitized `action` network message so peers can replay the motion, held item change, bubble, and VFX without needing a backend. When a world target is selected, the local runner also resolves it through `WorldInteractions` and triggers the same switch, coin, message, color-cycle, or jump-pad path as a click/proximity interaction; remote peers receive the existing `gameEvent` or `interaction` sync instead of applying local physics.

## Format Repair

`scripts/repair-gltf-pbr.mjs` converts glTF materials that still rely on `KHR_materials_pbrSpecularGlossiness` into standard `pbrMetallicRoughness`. Run it with:

```bash
npm run assets:repair-gltf-pbr
```

The script keeps diffuse textures/factors, estimates roughness from glossiness, removes the legacy extension declaration, and rewrites the `.gltf` as ordinary JSON.

## Held Items And VFX

Held items are runtime attachments that prefer the avatar right-hand bone, then left hand/spine, then a static front-of-body fallback. The selected item is stored on the player as `heldItemId`, persisted in localStorage, and sent through the `hello`/`join`/`state` P2P payloads. Authoring presets in `src/emotes/HeldItemPoses.js` keep prop-specific hand poses and Action Macro metadata data-driven so future market items can add their own equip/action stance without changing the editor code.

Transient effects are handled by `src/rendering/EffectsManager.js` and are event-driven through `fx:ring` and `fx:burst`. World events, equipment changes, emotes, and authored motions use this shared path so future marketplace actions can add visual feedback without coupling directly to Three.js scene internals.

## Manifest World Objects

`public/manifest/worlds.json` can now define simple `objects` in addition to glTF props. The current runtime supports `box` and `cylinder` primitives, walkable static or moving box collision, side push-out, click interactions, proximity triggers, UI toasts, local VFX, networked `gameEvent` color-cycle state, and manifest-authored jump pads. A `motion: { "type": "oscillate" }` block moves the render object and refreshes its physics box each frame; grounded players are carried by the platform delta. A `jump-pad` interaction can specify `strength`, optional toast copy, and a proximity trigger radius/cooldown; the local player receives a physics launch impulse while peers receive synced pad VFX. Physics boxes expose a grounded surface tag in Debug, so future UGC tooling can validate whether a platform, pad, prop, or obstacle is being treated as floor, air, or a named surface without editing Three.js scene code.

## Size Budget

The default UI accepts local runtime files up to 8MB. Keep production avatar samples much smaller when possible, and prefer low-poly geometry, 256x256 textures, simple materials, and GLB/VRM.

Avatar picker thumbnails should be lightweight derivatives. Large source previews can stay in the ledger for traceability, but `thumbnail` should point at a web-sized image when possible.
