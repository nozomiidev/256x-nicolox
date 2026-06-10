import * as THREE from 'three';
import { PlayerAvatar } from './PlayerAvatar.js';
import { WORLD_CONFIG } from '../config/constants.js';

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
  }

  async createLocalPlayer(player) {
    const avatar = await this.createAvatar(player, true);
    this.localAvatar = avatar;
    return avatar;
  }

  async createAvatar(player, isLocal = false) {
    const asset = this.registry.getAvatar(player.avatarId);
    const loaded = await this.loader.loadModel(asset);
    const avatar = new PlayerAvatar({
      player,
      asset,
      scene: loaded.scene,
      animations: loaded.animations || [],
      labelLayer: this.labelLayer,
      isLocal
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
      existing.setName(player.name);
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

  setLocalFromBody(body, moveVector) {
    if (!this.localAvatar) return;
    this.localAvatar.root.position.copy(body.position);
    this.localAvatar.setLocomotion(moveVector.length(), body.grounded);
    if (moveVector.lengthSq() > 0.01) {
      this.localAvatar.root.rotation.y = Math.atan2(moveVector.x, moveVector.z);
    }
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

  playEmote(playerId, emoteId, duration) {
    this.avatars.get(playerId)?.playEmote(emoteId, duration);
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
      height: WORLD_CONFIG.avatarHeight
    };
  }

  localObject() {
    return this.localAvatar?.root || null;
  }

  setLocalRigProfile(profile) {
    this.localAvatar?.setRigProfile(profile);
  }

  setLocalRigTuning(patch) {
    this.localAvatar?.setRigTuning(patch);
  }

  toggleLocalSkeleton(visible) {
    this.localAvatar?.toggleSkeleton(visible);
  }

  localRigSummary() {
    return this.localAvatar?.rigSummary() || null;
  }
}
