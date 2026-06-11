# Verification

Last local verification: 2026-06-11 JST.

## Commands

```bash
npm run validate:assets
npm run validate:motion
npm run assets:repair-gltf-pbr
npm run build
npm run check
```

Observed result:

- asset validation: 10 avatars, 1 world, 6 emotes
- locomotion motion validation: walk blend-in, run promotion, stop fade-out, jump, landing, direction metadata, P2P transform clamping, and emote-blocked fallback pass
- production build: success
- fishbowl material repair: 3 legacy SpecGloss materials converted to standard PBR
- chunk split: app chunk, `vendor-ui`, and `vendor-3d`
- chunk-size warning: none after vendor chunk split
- public release gate: `npm run validate:public-release` intentionally fails while private-development samples remain bundled

## Browser Smoke

Development server:

- URL: `http://127.0.0.1:5173/`
- 10 avatar cards render
- new BOOTH samples load: `annie-256`, `uo-170`, `friet-256`, `onebu-256`, `arona-256`
- Rig tab reports bones/skinned meshes for the skinned samples
- Rig tab reports animation clip count and falls back to procedural animation when the selected sample has no embedded clips
- Rig tab Retarget Map shows 15 humanoid slots, can set a manual runtime bone override, and reset back to automatic mapping
- Rig tab `Show rig axes` was verified on `http://127.0.0.1:5173/?rig-axis-check`: the checkbox rendered, ON reported `Axes 15` and `15 mapped local XYZ axes visible`, OFF returned to `Axes off`, the 3D screenshot pixel check was nonblank, and fresh console errors were empty
- Rig tab Expression morph map was verified on `http://127.0.0.1:5173/?expression-check`: Lowpoly Shii Professor mapped blink/angry/sorrow targets, Friet 256 mapped joy/mouthA/mouthO and listed 40 morph targets, chat send worked, and current-page console errors were empty
- Rig tab gait controls were verified on `http://127.0.0.1:5173/?gait-check-2`: Stride, Knee lift, Hip bounce, and Body lean sliders updated DOM values, Rig summary moved to an edited preset, Copy JSON showed `Rig JSON copied`, and fresh console errors after the action were empty
- Rig tab Material mode was verified on `http://127.0.0.1:5173/?material-check`: selecting `Clay` updated the Rig summary, Material inspector reported `mode: Clay`, Mats/Tex chips rendered, the toast showed `Material: clay`, desktop and mobile screenshot pixel checks were nonblank, and fresh console errors were empty
- Rig tab Clip workbench was verified on `http://127.0.0.1:5173/?clip-workbench-check`: the workbench rendered, the no-embedded-clips fallback message was visible for the current sample, the screenshot pixel check was nonblank, and fresh console errors were empty
- Rig/Make UI was rechecked on `http://127.0.0.1:5173/?clip-bake-ui-check`: 10 avatar cards rendered, Rig tab stayed active, Clip workbench rendered, Make tab and `Live take` controls were present, and current-page console errors were empty
- Embedded clip baking was verified with a synthetic Three.js `QuaternionKeyframeTrack`: `RightArm.quaternion` resolved through a mock retarget map to `rightUpperArm`, produced 5 editable frames, keyed `rightUpperArm`, and sampled the final X rotation as `-1.00`
- Rig tab Skin weight overlay was verified on `http://127.0.0.1:5173/?skin-weight-check`: `Show skin weights` rendered, enabling it reported one active weight overlay and `1 overlay meshes / 768 vertices / zero 0 / weak 0 / avg max 1`, the screenshot pixel check was nonblank, and fresh console errors were empty
- Rig tab foot-contact stabilization was verified on `http://127.0.0.1:5173/?foot-contact-check`: Rig summary reported `Foot contact grounded / correction +0.000m / mesh minY 0.000 / height 1.45m`, and current-page console errors were empty
- Runtime secondary-motion layer was verified on `http://127.0.0.1:5173/?secondary-motion-check`: playing `Dance` and opening the Rig tab reported `Layer 0.932`, `Secondary motion active / intensity 0.93 / yaw 6.25`, 10 avatar cards rendered, and current-page console errors were empty
- Runtime locomotion motion layer was verified with `npm run validate:motion` for walk blend-in, run promotion, stop fade-out, jump, landing, forward/strafe/turn metadata, P2P transform clamping, and blocked-emote fallback. Browser UI was checked on `http://127.0.0.1:5173/?direction-locomotion-check`: Rig tab reported `Locomotion motion`, `weight`, `speed`, and `dir` fields rendered, and current-page console errors were empty
- Footstep contact VFX was verified on mobile viewport `http://127.0.0.1:5173/?footstep-mobile-check`: virtual stick drag produced Debug `Footsteps 0/10` after decals faded, with fresh console errors empty
- Motion-strength VFX was verified on `http://127.0.0.1:5173/?motion-fx-check`: loading `Dance`, applying `Subtle arcs`, and pressing `Play motion` produced `Dance editable polished`, Debug `FX2` and `Trails 2/34` during playback, with current-page console errors empty
- Explicit keyed VFX markers were verified on `http://127.0.0.1:5173/?keyed-fx-check`: `Frame FX` listed `Motion trail` and `Impact sparks`, updating a `Wave` key to each value and pressing `Play motion` produced rising Debug FX/Trail counters, with current-page console errors empty
- Held item select changes local state and player list
- All six standard emote buttons run built-in keyframe motions without console errors
- Render quality select updates Debug values
- Debug reports local physics surface as floor, air, or a named static box
- Static box physics supports walkable tops, side push-out, and falling off platforms
- Manifest jump pad was verified on `http://127.0.0.1:5173/?jump-pad-check`: the blue cylinder rendered in the world, clicking it showed the `Launch pad` toast, Debug reported `Surface air`, FX rose to `17`, and current-page console errors/warnings were empty
- Manifest moving platform was verified on `http://127.0.0.1:5173/?moving-platform-check`: the world loaded with the additional platform object, 10 bundled avatar samples still rendered, and current-page console errors/warnings were empty. A Node physics smoke confirmed `updateStaticBox` carries a grounded player by the moving platform delta and `launchPlayer` still records a launch impulse.
- ZIP avatar import UI was verified on `http://127.0.0.1:5173/?zip-import-ui-check`: the drop zone accept list is `.glb,.gltf,.vrm,.fbx,.zip`, the visible label includes `ZIP`, 10 bundled avatar cards still render, and current-page console errors were empty
- Motion JSON paste/import/play path works
- BVH motion import was verified with a synthetic BVH parser smoke test: `importBvhMotion` produced `BVH synthetic`, 4 editable frames over 1s, mapped 9 humanoid bones, generated nonzero root motion, and inserted a `trail` event marker. Browser UI was verified on `http://127.0.0.1:5173/?bvh-ui-check`: Make tab exposes `.bvh` import, Action Macro effects list `trail`/`impact`, 10 avatar cards render, and current-page console errors were empty
- Local animation-asset import was verified with a synthetic Mixamo-style Three.js `AnimationClip`: `bakeImportedAnimationClipToMotion` produced `Asset Mixamo Smoke Wave`, 4 editable frames over 1s, mapped 7 humanoid tracks, scaled large hips root motion with `rootScale 0.05`, and keyed hips/spine/head/arm/leg slots. Browser UI was verified on `http://127.0.0.1:5173/?animation-asset-ui-check`: Make tab exposes `.glb,.gltf,.vrm,.fbx` import, 10 avatar cards render, and current-page console errors were empty
- Imported Clips session shelf was verified on `http://127.0.0.1:5173/?imported-clip-shelf-check-3`: Make tab shows the Imported Clips section, empty-state text, clip-asset import controls, 10 avatar cards render, and current-page console errors were empty
- ZIP animation-asset import UI was verified on `http://127.0.0.1:5173/?zip-animation-asset-ui-check`: Make tab clip-asset accept list is `.glb,.gltf,.vrm,.fbx,.zip`, the visible label includes `ZIP`, Imported Clips empty-state text renders, 10 avatar cards render, and current-page console errors were empty. The shared ZIP model-pack selector was also smoke-tested with a synthetic ZIP containing `motions/walk.gltf` and sidecar files; it selected `motions/walk.gltf`, detected `gltf`, produced a `walk.gltf` model file, and returned a model object URL before cleanup
- Bone pose keyframes can be captured from the Make tab and replayed as authored motion
- Make tab exposes 45 XYZ controls for hips, spine, head, arms, hands, legs, and feet
- Make tab Motion Templates can load editable wave/clap/jump/sit/dance/point drafts
- Make tab pose mirror and reset helpers update the keyed pose controls
- Pose preset buttons and timeline frame preview work in the Make tab
- Make tab IK Assist was verified on `http://127.0.0.1:5173/?ik-assist-check`: `R Reach` selected `rightArm`, set reach/height/side/bend to `0.95/0.35/0.4/0.2`, keyed `rightUpperArm/rightLowerArm/rightHand`, updated `rightUpperArm` to `-1.15/0.4/-0.45`, `Play motion` started, and current-page console errors were empty
- Make tab IK target overlay was verified on `http://127.0.0.1:5173/?ik-target-overlay-check`: applying `R Reach` kept the right-arm pose/mask values and Debug reported `Overlay 187 pose segments + ik target` with current-page console errors empty
- Make tab held-item pose authoring was verified on `http://127.0.0.1:5173/?held-item-pose-check`: selecting `wand` and pressing `Item pose key` equipped `Spark wand`, filled `Wand cast`/`Cast!`/`Equip sparkle`, set right-arm IK to `0.9/0.35/0.3/0.25`, keyed root/pose values with `spine/head/leftUpperArm/leftLowerArm/rightUpperArm/rightLowerArm/rightHand`, exported a `256x.actionMacro` payload with `heldItemId: wand`, 10 motion frames, and an `equip` event marker, and current-page console errors were empty
- Make tab held-item action clips were verified on `http://127.0.0.1:5173/?held-item-clip-check`: selecting `brush` and pressing `Item action clip` loaded `Rig brush clip` with 5 frames over 1.65s, one `motion` event marker, 105/225 active pose channels, P2P action 34%, a masked neutral return key, and `Action: Rig brush` ran without current-page console errors
- Make tab curve select stores per-key interpolation modes and exported/imported motion JSON keeps them
- Make tab transition envelope was verified on `http://127.0.0.1:5173/?motion-fade-check`: `Fade in` and `Fade out` fields rendered, changing them to `0.35` and `0.45` updated Motion Budget, `Copy JSON` exported `transition.fadeIn=0.35` and `transition.fadeOut=0.45`, `Play motion` showed `Motion playback started`, the 3D screenshot pixel check was nonblank, and fresh console errors were empty
- Make tab frame FX/bubble markers are saved in motion JSON and fire during playback
- Motion keys can be selected, loaded into controls, updated, duplicated, and removed from the Make tab
- Make tab locomotion templates were verified on `http://127.0.0.1:5173/?locomotion-template-check`: `Walk loop`, `Run loop`, `Jump arc`, `Land settle`, and `Turn 180` buttons rendered; loading `Run loop` set the draft to `Run Loop editable`, duration `0.82`, loop enabled, Motion Budget showed pose channels, `Play motion` ran, and current-page console errors were empty
- `3D path preview` shows sampled root path, key markers, and cursor around the local avatar
- `Onion skin poses` shows keyframe and timeline-sample stick-pose ghosts around the local avatar
- Motion Budget reports frame count, active pose channels, JSON size, P2P action size, and warning states
- Motion library save/load/delete path works in the Make tab
- Action Macro draft run, save, and delete paths work in the Make tab
- Action Macro world actions were verified on `http://127.0.0.1:5173/?action-world-macro-check`: Make tab rendered `World target` and `World action` selects with manifest targets including `Sync Switch`, `Moving Platform`, and `Launch Pad`; selecting `launch-pad` + `auto` and pressing `Run draft` launched the local player, Debug reported `Surface air`, FX rose to `31`, `Copy JSON` exported `worldTargetId: launch-pad` and `worldAction: auto`, and current-page console errors were empty
- fishbowl glTF repair introduced no new post-reload console warnings

Production preview:

- URL: `http://127.0.0.1:4173/`
- 10 avatar cards render
- UI version: `v0.2.0`
- `./site.webmanifest` is linked
- `dist/sw.js`, `dist/site.webmanifest`, and `dist/icons/nicolox-icon.svg` are emitted
- Production preview Debug tab showed the new Surface field with no console errors
- Make tab pose presets and `Preview timeline frame` were verified with no console errors
- Make tab `3D path preview` toggle was verified in production preview with no console errors
- Make tab `Onion skin poses` toggle was verified on `http://127.0.0.1:5173/?onion-skin-check-2`; Debug reported `Overlay 85 pose segments` and current-page console errors were empty
- Make tab dope-sheet key timeline was verified on `http://127.0.0.1:5173/?dopesheet-check`: it rendered 5 key markers with edge keys clamped at `3.5%` and `96.5%`, clicking key 2 selected it, updated `motion-time` to `0.35`, moved the cursor to `24.1379%`, and current-page console errors were empty
- Make tab `Motion Templates` were verified by loading `Dance`; the draft became `Dance editable` with 5 frames, 2.35s duration, and no current-page console errors
- Make tab Motion Polish was verified on `http://127.0.0.1:5173/?motion-polish-check`: loading `Dance`, applying `Subtle arcs`, and inspecting the result produced `Dance editable polished` with 8 frames, 216/360 active pose channels, P2P action 73%, keyed hips/spine/head/arms/legs, and no current-page console errors
- Make tab sparse pose-mask playback was verified on `http://127.0.0.1:5173/?pose-mask-check`: loading the `Wave` Motion Template produced `Wave editable`, Motion Budget reported `Pose channels 24/225` and `Keyed bones: head, rightUpperArm`, and current-page console errors were empty
- Make tab explicit Pose Mask UI was verified on `http://127.0.0.1:5173/?pose-mask-ui-check`: 15 humanoid mask checkboxes rendered, `Mask all` checked all 15, `Clear mask` cleared all, `Mask changed` inferred `Head` and `R Upper Arm` from the current wave pose, and current-page console errors were empty
- Make tab FPS frame-grid timing was verified on `http://127.0.0.1:5173/?frame-grid-check`: `Frame grid` rendered at 12 fps, `motion-time` and `motion-timeline` used `0.083` second steps, `Next`/`Prev` scrubbed `0 -> 0.083 -> 0`, `Key +1`/`Key -1` moved selected key 1 between `0.00s` and `0.08s`, `Snap key` moved a manually updated `0.111s` key to `0.083s`, and current-page console errors were empty
- Make tab budget-aware `Bake grid` was verified on `http://127.0.0.1:5173/?bake-grid-budget-check`: loading `Dance` started from 5 keys and P2P action 30%, `Bake grid` resampled to 11 linear keys with P2P action 73%, `Undo` restored 5 keys, and current-page console errors were empty
- Make tab `Live key` runtime-pose capture was verified on `http://127.0.0.1:5173/?live-key-check-2`: after playing `Wave`, stepping to `0.498s`, and clicking `Live key`, the draft grew from 5 to 6 keys, the selected key had a 6-bone pose mask including spine/head/arms, Motion Budget reported P2P action 37%, `Play motion` started playback, and current-page console errors were empty
- Make tab `Live take` recording was verified on `http://127.0.0.1:5173/?live-take-fallback-check`: loading `Wave`, clicking `Live take`, and then `Play motion` produced `Live take 1.45s` with 10 keys, 180/450 active pose channels, keyed spine/head/arms, P2P action 68%, `Motion playback started`, and current-page console errors were empty
- Make tab Undo/Redo was verified on `http://127.0.0.1:5173/?undo-redo-check`: loading the `Dance` Motion Template changed `Wave editable` to `Dance editable`, enabled `Undo`, `Undo` restored `Wave editable` and enabled `Redo`, `Redo` restored `Dance editable`, and current-page console errors were empty
- Make tab Undo/Redo keyboard shortcuts were verified on `http://127.0.0.1:5173/?shortcut-check`: loading `Wave` then `Dance` enabled history, `Ctrl+Z` restored `Wave editable`, `Ctrl+Shift+Z` restored `Dance editable`, and current-page console errors were empty
- Make tab 45-channel humanoid XYZ pose controls were captured into motion JSON with 15 pose keys per frame and verified in production preview with no console errors
- Make tab per-key curve select was verified by saving a `hold` key, exporting JSON, importing it back, and replaying with no console errors
- Make tab frame event marker was verified by saving a `motion` FX plus bubble, replaying, exporting JSON, and checking Motion Budget event count with no console errors
- Make tab Motion Budget panel was verified in production preview and updated after pose/keyframe edits with no console errors
- Motion Library reuse was verified on `http://127.0.0.1:5173/?library-reuse-check`: saving `Dance editable` created a row with `Play`, `Macro`, `Load`, and `Delete`, `Play` showed `Motion: Dance editable`, `Macro` filled the Action Macro form with `Dance editable` and `motion`, and current-page console errors were empty
- Action Macro JSON packages were verified on `http://127.0.0.1:5173/?action-json-check`: `Copy JSON` wrote a `256x.actionMacro` package with motion frames into `Action JSON`, `Load JSON` saved a `JSON action smoke` macro row with `Run`, `Load`, `Copy`, and `Delete`, saved-row `Copy` rewrote the package, saved-row `Load` restored the macro form and motion draft, and current-page console errors were empty
- Rig tab Retarget Map was verified on `http://127.0.0.1:5173/?rig-retarget-check`: 15 slots rendered, a temporary `rightHand -> Head` override showed as 1 manual mapping, reset returned to 0 manual mappings, and current-page console errors were empty

## P2P Smoke

Chrome two-tab manual signaling was verified:

1. Host tab clicked `Host offer`.
2. Guest tab pasted host offer and clicked `Guest answer`.
3. Host tab pasted guest answer and clicked `Apply answer`.
4. Both tabs reached `connected`.
5. A host chat message appeared in the guest chat log.
6. Debug RTT updated through ping/pong.

Observed states:

- host: `host / connected`
- guest: `guest / connected`
- host RTT: `5 ms`
- guest RTT: `11 ms`

TURN is still not bundled; networks with strict NAT may require future `iceServers` configuration.
