# Changelog

## 0.2.0 - 2026-06-10

- Expanded bundled 256fes avatar samples to 10 entries across VRM, FBX, and GLB.
- Added session-only ZIP avatar import for BOOTH-style packs containing VRM, GLB, glTF, or FBX files.
- Added runtime rig inspection, skinning diagnostics, saved rig presets, and skeleton overlay support.
- Added mapped local XYZ rig-axis overlays for runtime bone orientation debugging.
- Added a 3D skin-weight heatmap overlay for inspecting skinned mesh vertex influence strength.
- Added lightweight grounded foot-contact stabilization and Rig tab correction diagnostics.
- Added editable Rig tab retarget maps so mixed VRM/FBX/GLB avatars can override humanoid slot to runtime bone bindings.
- Added richer procedural gait tuning for stride, knee lift, foot roll, hip bounce, body lean, and airborne bracing.
- Added grounded footstep contact events with short-lived foot decals, dust particles, and Debug FX counters.
- Added motion-strength trail and impact VFX for authored motions, emotes, and P2P action playback.
- Added per-avatar material mode switching and Rig tab material diagnostics for Source, Flat PBR, Toon, Unlit, and Clay inspection.
- Added embedded animation clip semantic mapping so future GLB/glTF/FBX clips can drive bones without procedural rig overwrite.
- Added Rig tab Clip workbench controls for embedded animation clip Preview, Loop, and Auto idle/walk inspection.
- Added embedded AnimationClip baking so rigged GLB/glTF/VRM/FBX clips can become editable Make tab motions with P2P budget fitting.
- Added morph-target expression animation for blink, chat mouth motion, and emote reactions on compatible VRM/FBX/glTF avatars.
- Reworked the six standard emotes into built-in keyframe motions with distinct root and bone poses.
- Added Make tab keyframe motion authoring with root motion, bone-pose keys, JSON export/import, and P2P motion playback.
- Added BVH motion import using Three.js `BVHLoader`, with common BVH bone-name retargeting into editable 15-slot humanoid motion keys.
- Added local GLB/glTF/VRM/FBX animation-asset import that bakes embedded clips into editable Make motions through a generic humanoid retarget map.
- Added a runtime secondary-motion animation layer that adds velocity, yaw, airborne, and emote-driven follow-through to mapped humanoid bones.
- Added Make tab Live key capture for converting the current runtime skeleton pose into editable motion keyframes.
- Added Make tab Live take recording for sampling short runtime or draft-sampler motion passes into budget-aware editable keyframes.
- Added per-motion fade in/out envelopes that blend root motion, bone poses, and rig tuning during playback.
- Added sparse motion `poseMask` playback so authored actions no longer overwrite unkeyed idle/walk bones.
- Added Make tab Pose Mask controls for explicit keyed-bone masks, including zero-return limb keys.
- Added editable Motion Templates that load the six built-in emotes into the Make tab for remixing and action authoring.
- Added pose presets and timeline frame preview to make custom motion authoring faster.
- Added Motion Polish presets that resample sparse drafts and add additive body arcs, counter-motion, follow-through, and root bounce within P2P budget.
- Added Make tab IK Assist for generating arm/leg reach, hold, point, plant, and kick pose keys from lightweight limb targets.
- Added a 3D IK target overlay so Make tab limb targets are visible in the avatar-local editor space.
- Added held-item pose key presets for coin, wand, tile, and brush actions that combine equipment, IK, root/body pose, frame FX, and Action Macro metadata.
- Added held-item action clip generation so coin, wand, tile, and brush can load multi-key anticipation/action/follow-through/return motions into the Make tab.
- Added a Make tab dope-sheet key timeline with clickable key selection, event markers, and pose-density markers.
- Added Make tab FPS frame-grid timing controls for timeline stepping, selected-key snapping, and one-frame key nudging.
- Added Make tab budget-aware frame-grid baking to resample authored motions into dense editable keyframes while preserving event markers.
- Added Make tab motion draft Undo/Redo with a 32-step local edit history.
- Added Make tab keyboard shortcuts for motion draft Undo/Redo.
- Added Make tab keyframe selection, in-place update, duplication, and row-level editing controls.
- Added per-key motion interpolation curves for smooth, linear, ease-in, ease-out, hold, and snap timing.
- Added per-key motion event markers for timed VFX and overhead bubbles during authored action playback.
- Added explicit `trail` and `impact` motion event/action macro effect types for authored action accents.
- Added a 3D root/path preview overlay for authored motions with sampled trajectory, key markers, facing ticks, and timeline cursor.
- Added Onion Skin pose ghosts for authored motions so keyframe and current timeline body silhouettes can be compared in 3D.
- Expanded Make tab bone-pose authoring to 15 humanoid XYZ channels with mirror/reset helpers and richer XYZ pose presets.
- Added Motion Budget diagnostics for frame density, active pose channels, JSON size, and P2P action payload cost.
- Added a local motion library for saving, loading, and deleting authored motion drafts.
- Added Motion Library Play and Macro actions so saved motions can be replayed or turned into Action Macro drafts.
- Added Action Macros that package motion drafts with VFX, held item changes, bubbles, local storage, and P2P replay.
- Added Action Macro JSON package copy/load support for portable UGC action sharing.
- Added held item attachments, action VFX, render quality profiles, material repair, and manifest-driven world objects.
- Added walkable static-box physics, side push-out, landing feedback, and Debug surface reporting.
- Added a glTF SpecGloss-to-standard-PBR repair workflow and converted the bundled fishbowl prop.
- Added asset validation, PWA metadata, Service Worker static caching, vendor chunk splitting, and verification docs.
- Verified Chrome two-tab manual WebRTC signaling, chat sync, and ping/pong RTT diagnostics.

Third-party BOOTH assets marked as private-development samples must be reviewed or removed before a public production release.
