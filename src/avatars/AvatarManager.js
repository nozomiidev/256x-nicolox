import * as THREE from 'three';
import { PlayerAvatar } from './PlayerAvatar.js';
import { RigPresetStore } from './RigPresetStore.js';
import { WORLD_CONFIG } from '../config/constants.js';
import { MATERIAL_MODES } from './MaterialController.js';

export class AvatarManager {
  constructor({ registry, loader, renderer, physics, store, bus, labelLayer }) {
    this.registry = registry;
    this.loader = loader;
    this.renderer = renderer;
    this.physics = physics;
    this.store = store;
    this.bus = bus;
    this.labelLayer = labelLayer;
    this.avatars = new Map();
    this.rigPresets = new RigPresetStore();
    this.materialModes = new Map();
  }

  async createLocalPlayer(player) {
    const avatar = await this.createAvatar(player, true);
    this.localAvatar = avatar;
    return avatar;
  }

  async createAvatar(player, isLocal = false) {
    const asset = this.registry.getAvatar(player.avatarId);
    const loaded = await this.loader.loadModel(asset);
    const rigPreset = this.rigPresets.get(asset.id);
    const materialMode = this.materialModes.get(asset.id) || readMaterialMode(asset.id);
    const avatar = new PlayerAvatar({
      player,
      asset,
      scene: loaded.scene,
      animations: loaded.animations || [],
      rigPreset,
      materialMode,
      labelLayer: this.labelLayer,
      isLocal,
      bus: this.bus
    });
    avatar.snapTransform({
      position: player.position || [0, 0, 0],
      rotationY: player.rotationY || 0
    });
    this.avatars.set(player.id, avatar);
    this.renderer.add(avatar.root);
    return avatar;
  }

  async replaceAvatar(playerId, avatarId) {
    const current = this.avatars.get(playerId);
    if (!current) return null;
    const player = { ...current.player, avatarId };
    const position = current.root.position.toArray();
    const rotationY = current.root.rotation.y;
    current.dispose();
    this.avatars.delete(playerId);
    const next = await this.createAvatar({ ...player, position, rotationY }, current.isLocal);
    if (current.isLocal) this.localAvatar = next;
    return next;
  }

  async upsertRemotePlayer(peerId, player) {
    const existing = this.avatars.get(peerId);
    if (existing) {
      if (player.avatarId && player.avatarId !== existing.player.avatarId) {
        const next = await this.replaceAvatar(peerId, player.avatarId);
        next?.setName(player.name);
        next?.setHeldItem(player.heldItemId);
        return next;
      }
      existing.setName(player.name);
      existing.setHeldItem(player.heldItemId);
      return existing;
    }
    return this.createAvatar({ ...player, id: peerId }, false);
  }

  removePlayer(id) {
    const avatar = this.avatars.get(id);
    if (!avatar) return;
    avatar.dispose();
    this.avatars.delete(id);
  }

  setLocalFromBody(body, moveVector, intent = {}, dt = 0) {
    if (!this.localAvatar) return;
    this.localAvatar.root.position.copy(body.position);
    const previousRotation = this.localAvatar.root.rotation.y;
    let nextRotation = previousRotation;
    if (moveVector.lengthSq() > 0.01) {
      nextRotation = Math.atan2(moveVector.x, moveVector.z);
      this.localAvatar.root.rotation.y = nextRotation;
    }
    const turn = clamp(angleDelta(nextRotation, previousRotation) / Math.max(0.016, Number(dt) || 0.016) / 8, -1, 1);
    this.localAvatar.setLocomotion(moveVector.length(), body.grounded, {
      forward: intent.forward,
      strafe: intent.strafe,
      turn
    });
    this.localAvatar.targetPosition.copy(this.localAvatar.root.position);
    this.localAvatar.targetRotationY = this.localAvatar.root.rotation.y;
  }

  applyTransform(peerId, transform) {
    const avatar = this.avatars.get(peerId);
    if (!avatar) return;
    avatar.setTransform(transform);
  }

  showBubble(playerId, message) {
    this.avatars.get(playerId)?.showBubble(message);
  }

  playEmote(playerId, emoteId, duration, motion = null) {
    this.avatars.get(playerId)?.playEmote(emoteId, duration, motion);
  }

  playLocalClip(index, loop = false) {
    if (!this.localAvatar) return false;
    return this.localAvatar.playClipByIndex(index, loop);
  }

  playLocalDefaultClip() {
    this.localAvatar?.playDefaultClip();
  }

  bakeLocalClipToMotion(index, options = {}) {
    return this.localAvatar?.bakeClipToMotion(index, options) || null;
  }

  captureLocalRuntimeMotionFrame(time = 0) {
    return this.localAvatar?.captureRuntimeMotionFrame(time) || null;
  }

  setHeldItem(playerId, itemId) {
    return this.avatars.get(playerId)?.setHeldItem(itemId) || 'none';
  }

  setLocalHeldItem(itemId) {
    if (!this.localAvatar) return 'none';
    return this.localAvatar.setHeldItem(itemId);
  }

  async spawnShowcase() {
    const avatars = [...this.registry.avatars.values()];
    const positions = [
      [-3.6, 0, -3.4],
      [3.8, 0, 2.2]
    ];
    for (let i = 0; i < Math.min(2, avatars.length); i += 1) {
      await this.createAvatar(
        {
          id: `showcase-${i}`,
          name: i === 0 ? '256fes host' : 'Asset visitor',
          avatarId: avatars[i].id,
          position: positions[i],
          rotationY: i ? -0.7 : 0.7
        },
        false
      );
      this.avatars.get(`showcase-${i}`)?.playEmote(i ? 'dance' : 'wave', 2.8);
    }
  }

  update(dt, camera) {
    for (const avatar of this.avatars.values()) {
      avatar.update(dt, camera);
    }
  }

  localTransform() {
    const avatar = this.localAvatar;
    if (!avatar) return null;
    return {
      position: avatar.root.position.toArray().map((value) => Number(value.toFixed(3))),
      rotationY: Number(avatar.root.rotation.y.toFixed(3)),
      grounded: avatar.locomotion?.grounded ?? avatar.root.position.y <= 0.001,
      moving: Boolean(avatar.locomotion?.moving),
      speed: Number((avatar.locomotion?.speed || 0).toFixed(3)),
      forward: Number((avatar.locomotion?.forward || 0).toFixed(3)),
      strafe: Number((avatar.locomotion?.strafe || 0).toFixed(3)),
      turn: Number((avatar.locomotion?.turn || 0).toFixed(3)),
      height: WORLD_CONFIG.avatarHeight
    };
  }

  localObject() {
    return this.localAvatar?.root || null;
  }

  objectForPlayer(playerId) {
    return this.avatars.get(playerId)?.root || null;
  }

  setLocalRigProfile(profile) {
    this.localAvatar?.setRigProfile(profile);
  }

  setLocalRigTuning(patch) {
    this.localAvatar?.setRigTuning(patch);
  }

  setLocalMaterialMode(mode) {
    if (!this.localAvatar) return 'source';
    const next = this.localAvatar.setMaterialMode(mode);
    this.materialModes.set(this.localAvatar.asset.id, next);
    writeMaterialMode(this.localAvatar.asset.id, next);
    return next;
  }

  setLocalRigBoneMap(patch) {
    this.localAvatar?.setRigBoneMap(patch);
  }

  clearLocalRigBoneMap() {
    this.localAvatar?.clearRigBoneMap();
  }

  toggleLocalSkeleton(visible) {
    this.localAvatar?.toggleSkeleton(visible);
  }

  toggleLocalRigAxes(visible) {
    this.localAvatar?.toggleRigAxes(visible);
  }

  toggleLocalSkinWeights(visible) {
    this.localAvatar?.toggleSkinWeights(visible);
  }

  localRigSummary() {
    return this.localAvatar?.rigSummary() || null;
  }

  saveLocalRigPreset() {
    if (!this.localAvatar) return null;
    const preset = this.rigPresets.save(this.localAvatar.asset.id, this.localAvatar.rigPreset());
    this.localAvatar.markRigPresetSource('local');
    return preset;
  }

  resetLocalRigPreset() {
    if (!this.localAvatar) return null;
    this.rigPresets.remove(this.localAvatar.asset.id);
    this.localAvatar.resetRigPreset();
    return this.localAvatar.rigSummary();
  }

  localRigPresetJson() {
    if (!this.localAvatar) return '';
    return JSON.stringify(
      {
        assetId: this.localAvatar.asset.id,
        assetName: this.localAvatar.asset.name,
        ...this.localAvatar.rigPreset()
      },
      null,
      2
    );
  }
}

function readMaterialMode(assetId) {
  if (!assetId || !canUseStorage()) return 'source';
  const mode = localStorage.getItem(materialKey(assetId));
  return MATERIAL_MODES.includes(mode) ? mode : 'source';
}

function writeMaterialMode(assetId, mode) {
  if (!assetId || !canUseStorage()) return;
  if (mode === 'source') localStorage.removeItem(materialKey(assetId));
  else localStorage.setItem(materialKey(assetId), mode);
}

function materialKey(assetId) {
  return `256x:material-mode:${assetId}`;
}

function angleDelta(next, previous) {
  return Math.atan2(Math.sin(next - previous), Math.cos(next - previous));
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, Number(value) || 0));
}

function canUseStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}
