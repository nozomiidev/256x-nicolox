import * as THREE from 'three';
import { EmoteController } from '../emotes/EmoteController.js';
import { WORLD_CONFIG } from '../config/constants.js';
import { AttachmentController, normalizeHeldItemId } from './AttachmentController.js';
import { ClipAnimationController } from './ClipAnimationController.js';
import { bakeAnimationClipToMotion } from './ClipMotionBaker.js';
import { ExpressionController } from './ExpressionController.js';
import { FootContactStabilizer } from './FootContactStabilizer.js';
import { LocomotionMotionController } from './LocomotionMotionController.js';
import { MaterialController } from './MaterialController.js';
import { RigController } from './RigController.js';
import { SecondaryMotionController } from './SecondaryMotionController.js';

const Y_AXIS = new THREE.Vector3(0, 1, 0);

export class PlayerAvatar {
  constructor({ player, asset, scene, animations = [], rigPreset = null, materialMode = 'source', labelLayer, isLocal = false, bus = null }) {
    this.player = player;
    this.asset = asset;
    this.isLocal = isLocal;
    this.bus = bus;
    this.root = new THREE.Group();
    this.root.name = `Player:${player.id}`;
    this.visual = new THREE.Group();
    this.root.add(this.visual);
    this.targetPosition = new THREE.Vector3(...(player.position || [0, 0, 0]));
    this.targetRotationY = player.rotationY || 0;
    this.root.position.copy(this.targetPosition);
    this.root.rotation.y = this.targetRotationY;
    this.scene = scene;
    this.animations = animations;
    this.labelLayer = labelLayer;
    this.label = this.createLabel();
    this.bubbleTimer = 0;
    this.locomotion = { moving: false, grounded: true, speed: 0, forward: 0, strafe: 0, turn: 0 };
    this.footsteps = { phase: 0, lastAt: 0, active: false, nextSide: 'right' };
    this.motionFx = {
      previousLocal: new THREE.Vector3(),
      previousRotation: new THREE.Euler(),
      initialized: false,
      lastTrailAt: 0,
      lastImpactAt: 0,
      beatIndex: -1
    };
    this.rig = new RigController(scene, asset.rig || {}, rigPreset);
    this.expressions = new ExpressionController(scene, asset.expressions || asset.expression || {});
    this.attachments = new AttachmentController({ visual: this.visual, rig: this.rig });
    this.secondaryMotion = new SecondaryMotionController({
      root: this.root,
      visual: this.visual,
      rig: this.rig,
      settings: asset.secondaryMotion || asset.motionLayer || {}
    });
    this.locomotionMotion = new LocomotionMotionController({
      settings: asset.locomotionMotion || asset.locomotion || {}
    });
    this.emotes = new EmoteController(this.visual, this.rig, { onEvent: (event) => this.emitMotionEvent(event) });
    this.clipAnimation = new ClipAnimationController(scene, animations, asset.animation || {});
    this.installScene(scene);
    this.footContact = new FootContactStabilizer({ root: this.root, visual: this.visual, scene });
    this.materials = new MaterialController(scene, asset.materials || asset.materialProfile || {}, materialMode);
    this.setHeldItem(player.heldItemId);
    this.clipAnimation.playDefault();
  }

  installScene(scene) {
    const material = this.asset.material
      ? new THREE.MeshStandardMaterial({
          color: this.asset.material.baseColor || '#f0c987',
          roughness: 0.86,
          metalness: 0,
          flatShading: true
        })
      : null;
    scene.traverse((object) => {
      if (object.isMesh) {
        if (material) {
          object.material = material.clone();
        } else if (object.material) {
          object.material.flatShading = true;
          object.material.needsUpdate = true;
        }
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });

    const box = computeMeshBounds(scene);
    const size = box.getSize(new THREE.Vector3());
    const targetHeight = this.asset.displayHeight || WORLD_CONFIG.avatarHeight;
    const scale = size.y > 0 ? targetHeight / size.y : 1;
    scene.scale.setScalar(scale * (this.asset.scale || 1));
    scene.updateMatrixWorld(true);

    const scaledBox = computeMeshBounds(scene);
    const center = scaledBox.getCenter(new THREE.Vector3());
    scene.position.x -= center.x;
    scene.position.y -= scaledBox.min.y;
    scene.position.z -= center.z;
    scene.rotation.set(...(this.asset.rotationOffset || [0, 0, 0]));
    this.visual.add(scene);
  }

  createLabel() {
    const label = document.createElement('div');
    label.className = `player-label ${this.isLocal ? 'is-local' : ''}`;
    const name = document.createElement('div');
    name.className = 'player-name';
    name.textContent = this.player.name;
    const bubble = document.createElement('div');
    bubble.className = 'player-bubble';
    label.append(name, bubble);
    this.labelLayer.append(label);
    this.nameNode = name;
    this.bubbleNode = bubble;
    return label;
  }

  setName(name) {
    this.player.name = name;
    this.nameNode.textContent = name;
  }

  setTransform({ position, rotationY, moving, speed, grounded, forward, strafe, turn }) {
    if (position) this.targetPosition.set(position[0], position[1], position[2]);
    if (Number.isFinite(rotationY)) this.targetRotationY = rotationY;
    if (typeof moving === 'boolean' || Number.isFinite(speed)) {
      this.setLocomotion(speed || (moving ? 1 : 0), grounded ?? true, { forward, strafe, turn });
    } else if (position) {
      const distance = this.root.position.distanceTo(this.targetPosition);
      this.setLocomotion(distance > 0.025 ? 1 : 0, true, { forward: distance > 0.025 ? 1 : 0, strafe: 0, turn: 0 });
    }
  }

  snapTransform({ position, rotationY }) {
    this.setTransform({ position, rotationY });
    this.root.position.copy(this.targetPosition);
    this.root.rotation.y = this.targetRotationY;
  }

  showBubble(message) {
    this.bubbleNode.textContent = message;
    this.bubbleNode.classList.add('visible');
    this.bubbleTimer = WORLD_CONFIG.bubbleMs / 1000;
    this.expressions.speak(message);
  }

  playEmote(id, duration, motion = null) {
    const clipDriven = !motion && this.clipAnimation.playEmote(id, duration);
    this.emotes.play(id, duration, motion);
    this.emotes.setClipDriven(clipDriven);
  }

  emitMotionEvent(event) {
    this.bus?.emit('avatar:motion-event', {
      ...event,
      playerId: this.player.id,
      position: this.root.position.toArray(),
      playerName: this.player.name
    });
  }

  setLocomotion(speed = 0, grounded = true, intent = {}) {
    this.locomotion.speed = Math.max(0, Number(speed) || 0);
    this.locomotion.grounded = grounded;
    this.locomotion.moving = this.locomotion.speed > 0.05;
    this.locomotion.forward = clampSigned(intent.forward, this.locomotion.moving ? 1 : 0);
    this.locomotion.strafe = clampSigned(intent.strafe, 0);
    this.locomotion.turn = clampSigned(intent.turn, 0);
  }

  update(dt, camera) {
    if (!this.isLocal) {
      this.root.position.lerp(this.targetPosition, 1 - Math.pow(0.0005, dt));
      const delta = this.targetRotationY - this.root.rotation.y;
      this.root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 10);
    }
    const clipState = this.clipAnimation.update(dt, this.locomotion);
    const locomotionRuntime = this.locomotionMotion.update(dt, this.locomotion, this.emotes.motionState(), clipState);
    this.emotes.update(dt, this.locomotion, {
      applyRig: !clipState.controlsRig,
      rootMotionScale: clipState.controlsRig ? 0.45 : 1,
      locomotionFrame: locomotionRuntime.frame
    });
    this.secondaryMotion.update(dt, this.locomotion, this.emotes.motionState(), clipState);
    this.updateMotionFx(dt, clipState);
    this.footContact.update(dt, this.locomotion);
    this.expressions.update(dt, {
      emoteId: this.emotes.active,
      time: this.emotes.time,
      duration: this.emotes.duration
    });
    this.updateFootsteps(dt);
    this.attachments.update(dt);
    this.updateLabel(dt, camera);
  }

  updateMotionFx(dt, clipState = {}) {
    if (!this.bus) return;
    const state = this.emotes.motionState();
    const clipActive = Boolean(clipState.manualPreview || clipState.semantic || clipState.active);
    if (!state.active && !clipActive) {
      this.motionFx.initialized = false;
      this.motionFx.beatIndex = -1;
      return;
    }

    const local = this.visual.position.clone();
    const rotation = this.visual.rotation.clone();
    if (!this.motionFx.initialized) {
      this.motionFx.previousLocal.copy(local);
      this.motionFx.previousRotation.copy(rotation);
      this.motionFx.initialized = true;
      return;
    }

    const localDelta = local.distanceTo(this.motionFx.previousLocal);
    const verticalDelta = Math.abs(local.y - this.motionFx.previousLocal.y);
    const rotationDelta =
      Math.abs(angleDelta(rotation.x, this.motionFx.previousRotation.x)) * 0.45 +
      Math.abs(angleDelta(rotation.y, this.motionFx.previousRotation.y)) * 0.65 +
      Math.abs(angleDelta(rotation.z, this.motionFx.previousRotation.z)) * 0.45;
    const clipBoost = clipState.controlsRig || clipState.manualPreview ? 0.18 : 0;
    const authoredBoost = state.hasMotion ? 0.16 : 0;
    const locomotionBoost = this.locomotion.moving ? Math.min(0.22, this.locomotion.speed * 0.12) : 0;
    const effectWeight = state.active ? state.weight : clipActive ? 0.65 : 0;
    const intensity = clamp01(localDelta * 12 + verticalDelta * 7 + rotationDelta + authoredBoost + clipBoost + locomotionBoost) * effectWeight;
    const now = performance.now();

    if (intensity > 0.13) {
      const interval = Math.max(58, 150 - intensity * 70);
      if (now - this.motionFx.lastTrailAt > interval) {
        this.motionFx.lastTrailAt = now;
        const heading = this.root.rotation.y + this.visual.rotation.y;
        const side = Math.sin((state.time || this.clipAnimation.clock || 0) * 13.5) * 0.14;
        const lift = 0.5 + Math.min(0.54, Math.abs(local.y) * 0.65) + Math.min(0.2, intensity * 0.12);
        const offset = new THREE.Vector3(side, lift, -0.08).applyAxisAngle(Y_AXIS, this.root.rotation.y);
        this.bus.emit('avatar:motion-trail', {
          playerId: this.player.id,
          playerName: this.player.name,
          kind: state.active === 'motion' ? 'motion' : state.active || clipState.semantic || 'motion',
          intensity,
          rotationY: heading,
          position: this.root.position.clone().add(offset).toArray(),
          direction: [Math.sin(heading), 0, Math.cos(heading)]
        });
      }
    }

    const beatIndex = Math.floor(((state.phase || 0) % 1) * 4);
    const strongBeat = beatIndex !== this.motionFx.beatIndex && beatIndex >= 0;
    const strongMotion = intensity > 0.72;
    if ((strongBeat && intensity > 0.34) || strongMotion) {
      if (now - this.motionFx.lastImpactAt > 260) {
        this.motionFx.lastImpactAt = now;
        this.motionFx.beatIndex = beatIndex;
        this.bus.emit('avatar:motion-impact', {
          playerId: this.player.id,
          playerName: this.player.name,
          kind: state.active === 'motion' ? 'motion' : state.active || 'motion',
          intensity,
          rotationY: this.root.rotation.y,
          position: this.root.position.clone().add(new THREE.Vector3(0, 0.04, 0)).toArray()
        });
      }
    } else if (strongBeat) {
      this.motionFx.beatIndex = beatIndex;
    }

    this.motionFx.previousLocal.copy(local);
    this.motionFx.previousRotation.copy(rotation);
  }

  updateFootsteps(dt) {
    if (!this.bus || !this.locomotion.grounded || !this.locomotion.moving || this.locomotion.speed <= 0.08) {
      this.footsteps.phase = 0;
      this.footsteps.active = false;
      return;
    }
    const speed = Math.min(1.6, Math.max(0.25, this.locomotion.speed));
    if (!this.footsteps.active) {
      this.footsteps.active = true;
      this.footsteps.phase = 0.52;
      this.emitFootstep(this.footsteps.nextSide, speed);
      return;
    }
    const previous = this.footsteps.phase;
    this.footsteps.phase = (this.footsteps.phase + dt * (1.7 + speed * 2.15)) % 1;
    if (previous <= 0.5 && this.footsteps.phase > 0.5) this.emitFootstep('right', speed);
    if (this.footsteps.phase < previous) this.emitFootstep('left', speed);
  }

  emitFootstep(side, speed) {
    const now = performance.now();
    if (now - this.footsteps.lastAt < 90) return;
    this.footsteps.lastAt = now;
    this.footsteps.nextSide = side === 'left' ? 'right' : 'left';
    const lateral = side === 'left' ? -0.16 : 0.16;
    const offset = new THREE.Vector3(lateral, 0.02, 0.08).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.root.rotation.y);
    this.bus.emit('avatar:footstep', {
      playerId: this.player.id,
      playerName: this.player.name,
      side,
      speed,
      rotationY: this.root.rotation.y,
      position: this.root.position.clone().add(offset).toArray()
    });
  }

  updateLabel(dt, camera) {
    if (this.bubbleTimer > 0) {
      this.bubbleTimer -= dt;
      if (this.bubbleTimer <= 0) this.bubbleNode.classList.remove('visible');
    }
    const top = this.root.position.clone().add(new THREE.Vector3(0, WORLD_CONFIG.avatarHeight + 0.42, 0));
    top.project(camera);
    const x = (top.x * 0.5 + 0.5) * this.labelLayer.clientWidth;
    const y = (-top.y * 0.5 + 0.5) * this.labelLayer.clientHeight;
    const hidden = top.z < -1 || top.z > 1;
    this.label.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    this.label.toggleAttribute('hidden', hidden);
  }

  dispose() {
    this.clipAnimation.dispose();
    this.attachments.dispose();
    this.materials.dispose();
    this.rig.dispose();
    this.root.removeFromParent();
    this.label.remove();
  }

  playDefaultClip() {
    this.clipAnimation.playDefault();
  }

  playClipByName(name) {
    return this.clipAnimation.playByName(name, false);
  }

  playClipByIndex(index, loop = false) {
    return this.clipAnimation.playByIndex(index, loop);
  }

  playClip(clip, loop) {
    return this.clipAnimation.play(clip, { loop });
  }

  bakeClipToMotion(index, options = {}) {
    const clip = this.clipAnimation.clipByIndex(index);
    if (!clip) return null;
    return bakeAnimationClipToMotion({
      clip,
      rig: this.rig,
      frameRate: options.frameRate,
      maxFrames: options.maxFrames
    });
  }

  captureRuntimeMotionFrame(time = 0) {
    const captured = this.rig.capturePose();
    const scale = (this.visual.scale.x + this.visual.scale.y + this.visual.scale.z) / 3;
    return {
      time: Number(time) || 0,
      profile: this.rig.profile || 'relaxed',
      interpolation: 'smooth',
      event: { effect: 'none', bubble: '' },
      root: {
        x: this.visual.position.x,
        y: this.visual.position.y,
        z: this.visual.position.z,
        rotX: this.visual.rotation.x,
        rotY: this.visual.rotation.y,
        rotZ: this.visual.rotation.z,
        scale: Number.isFinite(scale) ? scale : 1
      },
      pose: captured.pose,
      poseMask: captured.poseMask,
      tuning: { ...this.rig.tuning },
      capture: {
        source: 'runtime-bones',
        mappedCount: captured.mappedCount,
        assetId: this.asset.id,
        activeEmote: this.emotes.active || null
      }
    };
  }

  setRigProfile(profile) {
    this.rig.setProfile(profile);
  }

  setRigTuning(patch) {
    this.rig.setTuning(patch);
  }

  setMaterialMode(mode) {
    return this.materials.setMode(mode);
  }

  setRigBoneMap(patch) {
    this.rig.setBoneMap(patch);
  }

  clearRigBoneMap() {
    this.rig.clearBoneMap();
  }

  resetRigPreset() {
    this.rig.resetToConfig();
  }

  markRigPresetSource(source) {
    this.rig.markPresetSource(source);
  }

  rigPreset() {
    return this.rig.toPreset();
  }

  toggleSkeleton(visible) {
    this.rig.toggleSkeleton(this.root, visible);
  }

  toggleRigAxes(visible) {
    this.rig.toggleAxes(visible);
  }

  toggleSkinWeights(visible) {
    this.rig.toggleSkinWeights(visible);
  }

  rigSummary() {
    const animation = this.clipAnimation.summary();
    const expressions = this.expressions.summary();
    const materials = this.materials.summary();
    return {
      assetId: this.asset.id,
      assetName: this.asset.name,
      ...this.rig.summary(),
      animation,
      animationClips: animation.clips,
      locomotionMotion: this.locomotionMotion.summary(),
      secondaryMotion: this.secondaryMotion.summary(),
      expressions,
      materials,
      footContact: this.footContact.summary()
    };
  }

  setHeldItem(itemId) {
    const heldItemId = this.attachments.set(itemId);
    this.player.heldItemId = normalizeHeldItemId(heldItemId);
    return this.player.heldItemId;
  }
}

function computeMeshBounds(root) {
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3();
  const meshBounds = new THREE.Box3();
  let hasMesh = false;
  root.traverse((object) => {
    if (!object.isMesh || !object.geometry || object.userData?.ignoreBounds) return;
    const geometry = object.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox) return;
    meshBounds.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld);
    bounds.union(meshBounds);
    hasMesh = true;
  });
  if (hasMesh && Number.isFinite(bounds.min.x) && Number.isFinite(bounds.max.x)) return bounds;
  return new THREE.Box3(new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, WORLD_CONFIG.avatarHeight, 0.5));
}

function angleDelta(a = 0, b = 0) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function clampSigned(value, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(-1, Math.min(1, number));
}
