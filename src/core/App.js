import * as THREE from 'three';
import { AssetLoader } from '../assets/AssetLoader.js';
import { AssetRegistry } from '../assets/AssetRegistry.js';
import { AvatarManager } from '../avatars/AvatarManager.js';
import { bakeImportedAnimationClipToMotion } from '../avatars/ClipMotionBaker.js';
import { normalizeHeldItemId } from '../avatars/AttachmentController.js';
import { ChatManager } from '../chat/ChatManager.js';
import { DEFAULT_PLAYER, PERFORMANCE_BUDGET } from '../config/constants.js';
import { builtInMotionForEmote } from '../emotes/builtinMotions.js';
import { importBvhMotion } from '../emotes/BvhMotionImporter.js';
import { EMOTE_IDS } from '../emotes/emoteDefinitions.js';
import { analyzeMotionBudget } from '../emotes/MotionBudget.js';
import { locomotionMotionForTemplate } from '../emotes/locomotionMotions.js';
import { getMotionPolishPreset, polishMotion } from '../emotes/MotionPolish.js';
import { MOTION_POSE_KEYS, MotionStudio, resampleMotionToFrameGrid, sampleMotion } from '../emotes/MotionStudio.js';
import { ActionMacroStudio, createActionMacroDraft, normalizeActionMacro } from '../game/ActionMacroStudio.js';
import { WorldInteractions } from '../game/WorldInteractions.js';
import { NetworkAdapter } from '../network/NetworkAdapter.js';
import { WebRTCSignalingAdapter } from '../network/WebRTCSignalingAdapter.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { CameraController } from '../rendering/CameraController.js';
import { EffectsManager } from '../rendering/EffectsManager.js';
import { MotionPathPreview } from '../rendering/MotionPathPreview.js';
import { Renderer } from '../rendering/Renderer.js';
import { createId } from '../utils/id.js';
import { sanitizeText } from '../utils/sanitize.js';
import { createIntervalGate } from '../utils/throttle.js';
import { EventBus } from './EventBus.js';
import { StateStore } from './StateStore.js';
import { UIController } from '../ui/UIController.js';

export class App {
  constructor({ canvas, uiRoot, labelLayer }) {
    this.canvas = canvas;
    this.uiRoot = uiRoot;
    this.labelLayer = labelLayer;
    this.bus = new EventBus();
    this.bus.on('avatar:motion-event', (event) => this.handleAvatarMotionEvent(event));
    this.bus.on('avatar:motion-trail', (event) => this.handleAvatarMotionTrail(event));
    this.bus.on('avatar:motion-impact', (event) => this.handleAvatarMotionImpact(event));
    this.bus.on('avatar:footstep', (event) => this.handleAvatarFootstep(event));
    this.store = new StateStore();
    this.registry = new AssetRegistry({ store: this.store, bus: this.bus });
    this.renderer = new Renderer({ canvas, bus: this.bus, store: this.store });
    this.effects = new EffectsManager({ renderer: this.renderer, bus: this.bus });
    this.camera = new CameraController({ renderer: this.renderer });
    this.physics = new PhysicsWorld();
    this.loader = new AssetLoader({ registry: this.registry, bus: this.bus, store: this.store });
    this.rtc = new WebRTCSignalingAdapter({ bus: this.bus, store: this.store });
    this.network = new NetworkAdapter({ rtc: this.rtc, bus: this.bus, store: this.store });
    this.motionStudio = new MotionStudio();
    this.actionMacros = new ActionMacroStudio();
    this.importedAnimationMotions = [];
    this.keys = new Set();
    this.touchMove = new THREE.Vector2();
    this.jumpQueued = false;
    this.transformGate = createIntervalGate(PERFORMANCE_BUDGET.transformHz);
    this.pingGate = createIntervalGate(0.25);
    this.debugGate = createIntervalGate(4);
    this.frames = 0;
    this.fpsLast = performance.now();
    this.fps = 0;
    this.liveTakeRecording = false;
    this.ikTargetPreview = null;
  }

  async start() {
    this.store.set({ status: 'loading-assets' });
    await this.registry.load();
    this.renderer.init();
    this.motionPathPreview = new MotionPathPreview({ renderer: this.renderer });
    this.applyStoredSettings();
    this.camera.init();

    const player = this.createLocalPlayer();
    this.localBody = this.physics.createPlayerBody(player.id, player.position);
    this.avatars = new AvatarManager({
      registry: this.registry,
      loader: this.loader,
      renderer: this.renderer,
      physics: this.physics,
      store: this.store,
      bus: this.bus,
      labelLayer: this.labelLayer
    });
    await this.avatars.createLocalPlayer(player);
    await this.avatars.spawnShowcase();

    this.chat = new ChatManager({
      store: this.store,
      bus: this.bus,
      network: this.network,
      avatars: this.avatars
    });
    this.world = new WorldInteractions({
      renderer: this.renderer,
      physics: this.physics,
      bus: this.bus,
      store: this.store,
      network: this.network,
      avatars: this.avatars,
      loader: this.loader,
      registry: this.registry,
      getLocalBody: () => this.localBody
    });
    await this.world.initWorld();

    this.ui = new UIController({
      root: this.uiRoot,
      store: this.store,
      bus: this.bus,
      registry: this.registry,
      app: this
    });
    await this.ui.init();

    this.bindInput();
    this.bindNetwork();
    this.store.set({ status: 'running' });
    this.chat.system('Local room ready. Host or paste an offer to connect P2P.');
    requestAnimationFrame(() => this.tick());
  }

  createLocalPlayer() {
    const storedName = sanitizeText(localStorage.getItem('256x:name') || DEFAULT_PLAYER.name, 32);
    const storedAvatar = localStorage.getItem('256x:avatar') || DEFAULT_PLAYER.avatarId;
    const avatarId = this.registry.avatars.has(storedAvatar) ? storedAvatar : DEFAULT_PLAYER.avatarId;
    const heldItemId = normalizeHeldItemId(localStorage.getItem('256x:held-item') || 'none');
    const player = {
      id: sessionStorage.getItem('256x:player-id') || createId('player'),
      name: storedName || DEFAULT_PLAYER.name,
      avatarId,
      heldItemId,
      position: [...DEFAULT_PLAYER.spawn],
      rotationY: 0
    };
    sessionStorage.setItem('256x:player-id', player.id);
    this.store.set((state) => ({ ...state, localPlayer: player }));
    return player;
  }

  bindInput() {
    window.addEventListener('keydown', (event) => {
      if (this.isTypingTarget(event.target)) return;
      this.keys.add(event.code);
      if (event.code === 'Space') {
        event.preventDefault();
        this.queueJump();
      }
      const emoteIndex = Number(event.key) - 1;
      if (emoteIndex >= 0 && emoteIndex < EMOTE_IDS.length) this.playEmote(EMOTE_IDS[emoteIndex]);
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.code);
    });
  }

  bindNetwork() {
    this.bus.on('network:message', (message) => {
      this.handleNetworkMessage(message).catch((error) => {
        console.warn(error);
        this.bus.emit('ui:toast', { tone: 'bad', message: 'Network message failed' });
      });
    });
    this.bus.on('network:peer-left', ({ peerId }) => {
      this.removePeer(peerId);
    });
  }

  async handleNetworkMessage(message) {
    const local = this.store.get().localPlayer;
    if (message.from === local.id) return;
    if (['hello', 'join', 'state'].includes(message.type)) {
      const peer = this.cleanPeer(message);
      await this.avatars.upsertRemotePlayer(peer.id, peer);
      this.updatePeer(peer.id, peer);
      if (message.type === 'hello') this.network.send('join', this.localStatePayload());
      return;
    }
    if (message.type === 'transform') {
      this.avatars.applyTransform(message.from, message.payload);
      this.updatePeer(message.from, { id: message.from, lastSeen: Date.now(), transform: message.payload });
      return;
    }
    if (message.type === 'ping') {
      this.network.send('pong', { sentAt: message.payload.sentAt });
      return;
    }
    if (message.type === 'pong') {
      this.store.set((state) => ({
        ...state,
        network: { ...state.network, latencyMs: Math.max(0, Date.now() - Number(message.payload.sentAt || Date.now())) }
      }));
      return;
    }
    if (message.type === 'emote') {
      this.avatars.playEmote(message.from, message.payload.id, message.payload.duration, message.payload.motion);
      return;
    }
    if (message.type === 'action') {
      this.runActionMacro(message.payload, { playerId: message.from, announce: false });
      return;
    }
    if (message.type === 'leave') {
      this.removePeer(message.from);
      return;
    }
    if (message.type === 'interaction') {
      this.bus.emit('ui:toast', { tone: 'neutral', message: `${message.from.slice(0, 8)} interacted` });
    }
  }

  cleanPeer(message) {
    const payload = message.payload || {};
    return {
      id: payload.id || message.from,
      name: payload.name || 'Peer',
      avatarId: payload.avatarId || DEFAULT_PLAYER.avatarId,
      heldItemId: normalizeHeldItemId(payload.heldItemId),
      position: payload.position || [0, 0, 0],
      rotationY: payload.rotationY || 0,
      score: payload.score || 0,
      lastSeen: Date.now()
    };
  }

  updatePeer(id, patch) {
    this.store.set((state) => {
      const peers = new Map(state.peers);
      peers.set(id, { ...(peers.get(id) || {}), ...patch });
      return { ...state, peers };
    });
  }

  removePeer(id) {
    this.avatars?.removePlayer(id);
    this.store.set((state) => {
      const peers = new Map(state.peers);
      const peer = peers.get(id);
      peers.delete(id);
      return { ...state, peers };
    });
    this.chat?.system('Peer left the room.');
  }

  isTypingTarget(target) {
    return ['INPUT', 'TEXTAREA', 'SELECT'].includes(target?.tagName) || target?.isContentEditable;
  }

  tick() {
    const dt = Math.min(0.05, this.renderer.clock.getDelta());
    this.stepLocalPlayer(dt);
    this.world.update(dt);
    this.effects.update(dt);
    this.motionPathPreview?.follow(this.avatars?.localObject?.());
    this.camera.update(this.avatars.localObject(), dt);
    this.avatars.update(dt, this.renderer.camera);
    this.syncTransform();
    this.syncPing();
    this.updateDebug();
    this.renderer.render();
    requestAnimationFrame(() => this.tick());
  }

  stepLocalPlayer(dt) {
    const { forward, right } = this.camera.movementBasis();
    const z =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) +
      this.touchMove.y;
    const x =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touchMove.x;
    const inputLength = Math.hypot(x, z);
    const intent = {
      forward: inputLength > 0.001 ? clampNumber(z / inputLength, 0, -1, 1) : 0,
      strafe: inputLength > 0.001 ? clampNumber(x / inputLength, 0, -1, 1) : 0
    };
    const move = forward.multiplyScalar(z).add(right.multiplyScalar(x));
    const wasGrounded = this.localBody.grounded;
    this.physics.stepPlayer(this.localBody, { move, jump: this.jumpQueued }, dt);
    this.jumpQueued = false;
    if (!wasGrounded && this.localBody.grounded && this.localBody.lastLanding?.speed > 1.2) {
      this.bus.emit('fx:ring', {
        kind: 'motion',
        position: this.localBody.position
      });
    }
    this.avatars.setLocalFromBody(this.localBody, move, intent, dt);
  }

  syncTransform() {
    if (!this.transformGate()) return;
    const transform = this.avatars.localTransform();
    if (transform) this.network.send('transform', transform);
  }

  syncPing() {
    if (!this.pingGate()) return;
    if (this.store.get().network.state !== 'connected') return;
    this.network.send('ping', { sentAt: Date.now() });
  }

  updateDebug() {
    this.frames += 1;
    const now = performance.now();
    if (now - this.fpsLast >= 1000) {
      this.fps = Math.round((this.frames * 1000) / (now - this.fpsLast));
      this.frames = 0;
      this.fpsLast = now;
    }
    if (!this.debugGate(now)) return;
    const frame = this.renderer.frameInfo();
    const effects = this.effects.summary();
    this.store.set((state) => ({
      ...state,
      debug: {
        fps: this.fps,
        triangles: frame.triangles,
        drawCalls: frame.drawCalls,
        quality: frame.quality,
        effects: effects.active,
        footsteps: `${effects.footsteps}/${effects.totalFootsteps}`,
        trails: `${effects.trails}/${effects.totalTrails}`,
        peers: state.peers.size,
        surface: this.localBody?.groundedSurface || (this.localBody?.grounded ? 'floor' : 'air'),
        motionOverlay: this.motionPathPreview?.summary?.().label || 'hidden'
      }
    }));
  }

  localStatePayload() {
    const local = this.store.get().localPlayer;
    const transform = this.avatars.localTransform();
    return {
      id: local.id,
      name: local.name,
      avatarId: local.avatarId,
      heldItemId: local.heldItemId || 'none',
      position: transform?.position || local.position,
      rotationY: transform?.rotationY || 0,
      score: this.store.get().score
    };
  }

  async setName(name) {
    const clean = sanitizeText(name, 32) || DEFAULT_PLAYER.name;
    localStorage.setItem('256x:name', clean);
    this.store.set((state) => {
      const localPlayer = { ...state.localPlayer, name: clean };
      return { ...state, localPlayer };
    });
    this.avatars.localAvatar?.setName(clean);
    this.network.send('state', this.localStatePayload());
  }

  async selectAvatar(avatarId) {
    if (!this.registry.getAvatar(avatarId)) return;
    this.store.set((state) => {
      const localPlayer = { ...state.localPlayer, avatarId };
      return { ...state, localPlayer };
    });
    localStorage.setItem('256x:avatar', avatarId);
    await this.avatars.replaceAvatar(this.store.get().localPlayer.id, avatarId);
    this.avatars.setLocalHeldItem(this.store.get().localPlayer.heldItemId);
    this.network.send('state', this.localStatePayload());
    this.bus.emit('ui:toast', { tone: 'good', message: 'Avatar changed' });
  }

  async importAvatarFile(file) {
    const asset = await this.loader.loadLocalFile(file);
    await this.selectAvatar(asset.id);
    this.bus.emit('ui:toast', { tone: 'good', message: `Loaded ${asset.name}` });
  }

  sendChat(text) {
    this.chat.send(text);
  }

  playEmote(id, duration = 1.35) {
    const local = this.store.get().localPlayer;
    this.avatars.playEmote(local.id, id, duration);
    this.network.send('emote', { id, duration });
    this.emitLocalEffect(id === 'jump' ? 'motion' : 'emote');
    if (id === 'jump') this.queueJump();
  }

  playMotionDraft() {
    const motion = this.motionStudio.getMotion();
    const local = this.store.get().localPlayer;
    this.avatars.playEmote(local.id, 'motion', motion.duration, motion);
    this.network.send('emote', { id: 'motion', duration: motion.duration, motion });
    this.emitLocalEffect('motion');
    this.bus.emit('ui:toast', { tone: 'good', message: 'Motion playback started' });
  }

  playAnimationClip(index, loop = false) {
    const ok = this.avatars.playLocalClip(index, loop);
    this.bus.emit('ui:toast', {
      tone: ok ? 'good' : 'bad',
      message: ok ? `Clip ${Number(index) + 1} preview` : 'Clip unavailable'
    });
    return ok;
  }

  playDefaultAnimationClip() {
    this.avatars.playLocalDefaultClip();
    this.bus.emit('ui:toast', { tone: 'neutral', message: 'Clip auto mode' });
  }

  bakeAnimationClipToMotion(index, frameRate) {
    const source = this.avatars.bakeLocalClipToMotion(index, { frameRate, maxFrames: 16 });
    if (!source) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Clip bake unavailable' });
      return null;
    }
    let { motion, budget } = this.fitMotionToActionBudget(source, frameRate);
    motion = this.motionStudio.loadMotion(motion);
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', {
      tone: 'good',
      message: `Clip baked to ${motion.frames.length} keys / P2P ${Math.round(budget.networkUsage * 100)}%`
    });
    return { motion, budget };
  }

  previewMotionAt(time) {
    const motion = this.motionStudio.getMotion();
    const sample = sampleMotion(motion, Number(time) || 0);
    const preview = {
      version: motion.version,
      id: `${motion.id}-preview`,
      name: `${motion.name} preview`,
      duration: 0.42,
      loop: false,
      frames: [{ ...sample.frame, time: 0 }]
    };
    const local = this.store.get().localPlayer;
    this.avatars.playEmote(local.id, 'motion', preview.duration, preview);
    this.refreshMotionPathPreview(sample.frame.time);
    this.bus.emit('ui:toast', { tone: 'neutral', message: `Preview ${sample.frame.time.toFixed(2)}s` });
    return preview;
  }

  saveActionMacroDraft(options = {}) {
    const macro = this.createActionMacroPayload(options);
    const library = this.actionMacros.save(macro);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Action macro saved' });
    return library;
  }

  runActionMacroDraft(options = {}) {
    const macro = this.createActionMacroPayload(options);
    return this.runActionMacro(macro);
  }

  createActionMacroPayload(options = {}) {
    const local = this.store.get().localPlayer;
    return createActionMacroDraft({
      ...options,
      motion: this.motionStudio.getMotion(),
      heldItemId: options.heldItemId || local.heldItemId || 'none'
    });
  }

  exportActionMacroDraft(options = {}) {
    return this.exportActionMacro(this.createActionMacroPayload(options));
  }

  exportActionMacro(action) {
    const macro = normalizeActionMacro(action);
    return JSON.stringify(
      {
        type: '256x.actionMacro',
        version: 1,
        app: '256x-nicolox',
        exportedAt: new Date().toISOString(),
        action: macro
      },
      null,
      2
    );
  }

  importActionMacroJson(text) {
    const parsed = JSON.parse(String(text || ''));
    const macro = normalizeActionMacro(parsed?.action || parsed);
    const library = this.actionMacros.save(macro);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Action JSON loaded' });
    return { macro, library };
  }

  listActionMacros() {
    return this.actionMacros.list();
  }

  listWorldActionTargets() {
    return this.world?.listActionTargets?.() || [{ id: 'none', name: 'No world action', action: 'none' }];
  }

  deleteActionMacro(id) {
    const library = this.actionMacros.delete(id);
    this.bus.emit('ui:toast', { tone: 'neutral', message: 'Action macro deleted' });
    return library;
  }

  runSavedActionMacro(id) {
    const macro = this.actionMacros.get(id);
    if (!macro) return null;
    this.runActionMacro(macro);
    return macro;
  }

  runActionMacro(action, { playerId = this.store.get().localPlayer.id, announce = true } = {}) {
    const macro = normalizeActionMacro(action);
    const localId = this.store.get().localPlayer.id;
    const isLocal = playerId === localId;
    if (macro.heldItemId !== 'none') {
      if (isLocal) this.setHeldItem(macro.heldItemId);
      else {
        this.avatars.setHeldItem(playerId, macro.heldItemId);
        this.updatePeer(playerId, { id: playerId, heldItemId: macro.heldItemId, lastSeen: Date.now() });
      }
    }
    if (macro.bubble) this.avatars.showBubble(playerId, macro.bubble);
    this.avatars.playEmote(playerId, macro.emoteId, macro.duration, macro.motion);
    this.emitPlayerEffect(playerId, macro.effect);
    if (isLocal && macro.emoteId === 'jump') this.queueJump();
    if (isLocal && macro.worldTargetId !== 'none') {
      const result = this.world?.runActionTarget?.({
        targetId: macro.worldTargetId,
        action: macro.worldAction,
        announce
      });
      if (!result?.ok) this.bus.emit('ui:toast', { tone: 'bad', message: `World action failed: ${macro.worldTargetId}` });
    }
    if (announce) this.network.send('action', macro);
    if (isLocal) this.bus.emit('ui:toast', { tone: 'good', message: `Action: ${macro.name}` });
    return macro;
  }

  setHeldItem(itemId) {
    const heldItemId = normalizeHeldItemId(itemId);
    localStorage.setItem('256x:held-item', heldItemId);
    this.store.set((state) => {
      const localPlayer = { ...state.localPlayer, heldItemId };
      return { ...state, localPlayer };
    });
    this.avatars.setLocalHeldItem(heldItemId);
    this.network.send('state', this.localStatePayload());
    this.emitLocalEffect('equip');
    this.bus.emit('ui:toast', { tone: 'good', message: heldItemId === 'none' ? 'Hands empty' : 'Item equipped' });
  }

  setRenderQuality(profileId) {
    const renderQuality = this.renderer.setQualityProfile(profileId);
    localStorage.setItem('256x:render-quality', renderQuality);
    this.store.set((state) => ({ ...state, settings: { ...state.settings, renderQuality } }));
    this.bus.emit('ui:toast', { tone: 'neutral', message: `Render: ${renderQuality}` });
  }

  setMotionPathPreview(enabled) {
    const motionPathPreview = Boolean(enabled);
    localStorage.setItem('256x:motion-path-preview', motionPathPreview ? 'true' : 'false');
    this.store.set((state) => ({ ...state, settings: { ...state.settings, motionPathPreview } }));
    this.refreshMotionPathPreview();
    this.bus.emit('ui:toast', { tone: 'neutral', message: motionPathPreview ? 'Motion path visible' : 'Motion path hidden' });
  }

  setMotionOnionSkin(enabled) {
    const motionOnionSkin = Boolean(enabled);
    localStorage.setItem('256x:motion-onion-skin', motionOnionSkin ? 'true' : 'false');
    this.store.set((state) => ({ ...state, settings: { ...state.settings, motionOnionSkin } }));
    this.refreshMotionPathPreview();
    this.bus.emit('ui:toast', { tone: 'neutral', message: motionOnionSkin ? 'Onion skin visible' : 'Onion skin hidden' });
  }

  setIKTargetPreview(target = null) {
    this.ikTargetPreview = target
      ? {
          limb: String(target.limb || 'rightArm'),
          reach: clampNumber(target.reach, 0.75, 0, 1),
          height: clampNumber(target.height, 0, -1, 1),
          side: clampNumber(target.side, 0, -1, 1),
          bend: clampNumber(target.bend, 0.35, -1, 1)
        }
      : null;
    this.refreshMotionPathPreview();
  }

  applyStoredSettings() {
    const renderQuality = this.renderer.setQualityProfile(localStorage.getItem('256x:render-quality') || 'balanced');
    const motionPathPreview = localStorage.getItem('256x:motion-path-preview') === 'true';
    const motionOnionSkin = localStorage.getItem('256x:motion-onion-skin') === 'true';
    this.motionPathPreview?.setVisible(motionPathPreview || motionOnionSkin);
    this.store.set((state) => ({ ...state, settings: { ...state.settings, renderQuality, motionPathPreview, motionOnionSkin } }));
  }

  getMotionDraft() {
    return this.motionStudio.getMotion();
  }

  getMotionHistoryState() {
    return this.motionStudio.getHistoryState();
  }

  updateMotionDraft(patch) {
    const motion = this.motionStudio.setMotion(patch);
    this.refreshMotionPathPreview();
    return motion;
  }

  addMotionFrame(frame) {
    const motion = this.motionStudio.addFrame(frame);
    this.refreshMotionPathPreview(frame?.time);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Motion frame captured' });
    return motion;
  }

  captureRuntimeMotionFrame(time = 0) {
    const frame = this.avatars.captureLocalRuntimeMotionFrame(Number(time) || 0);
    if (!frame) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Runtime pose unavailable' });
      return null;
    }
    const motion = this.motionStudio.addFrame(frame);
    this.refreshMotionPathPreview(frame.time);
    this.bus.emit('ui:toast', {
      tone: 'good',
      message: `Runtime pose captured / ${frame.poseMask?.length || 0} bones`
    });
    return { motion, frame };
  }

  updateMotionFrame(index, frame) {
    const motion = this.motionStudio.updateFrame(index, frame);
    this.refreshMotionPathPreview(frame?.time);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Motion frame updated' });
    return motion;
  }

  duplicateMotionFrame(index) {
    const result = this.motionStudio.duplicateFrame(index);
    const frame = result.motion?.frames?.[result.index];
    this.refreshMotionPathPreview(frame?.time);
    this.bus.emit('ui:toast', {
      tone: result.added ? 'good' : 'neutral',
      message: result.added ? 'Motion frame duplicated' : 'Motion frame limit reached'
    });
    return result;
  }

  removeMotionFrame(index) {
    const motion = this.motionStudio.removeFrame(index);
    this.refreshMotionPathPreview(motion.frames[Math.min(index, motion.frames.length - 1)]?.time);
    return motion;
  }

  bakeMotionToFrameGrid(frameRate) {
    const source = this.motionStudio.getMotion();
    let { motion, budget } = this.fitMotionToActionBudget(source, frameRate);
    motion = this.motionStudio.loadMotion(motion);
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', {
      tone: 'good',
      message: `Motion baked to ${motion.frames.length} keys / P2P ${Math.round(budget.networkUsage * 100)}%`
    });
    return motion;
  }

  async recordRuntimeMotionTake({ duration, frameRate } = {}) {
    if (this.liveTakeRecording) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Live take already recording' });
      return null;
    }
    this.liveTakeRecording = true;
    const source = this.motionStudio.getMotion();
    const takeDuration = clampNumber(duration, source.duration || 1.5, 0.25, 4);
    const fps = clampNumber(Math.round(frameRate || 12), 12, 4, 60);
    const sampleTimes = liveTakeSampleTimes(takeDuration, fps, 16);
    this.bus.emit('ui:toast', { tone: 'neutral', message: `Live take recording ${sampleTimes.length} keys` });
    const startedAt = performance.now();
    const frames = [];
    try {
      for (const time of sampleTimes) {
        await waitUntilElapsed(startedAt, time);
        const frame = this.avatars.captureLocalRuntimeMotionFrame(time);
        if (frame) frames.push(frame);
      }
      if (!frames.length) {
        this.bus.emit('ui:toast', { tone: 'bad', message: 'Live take unavailable' });
        return null;
      }
      const sourceFrames = hasActiveMotionPose(frames) || !hasActiveMotionPose(source.frames) ? frames : sampleMotionTakeFrames(source, sampleTimes);
      const captureSource = sourceFrames === frames ? 'runtime' : 'motion-sampler';
      const take = {
        ...source,
        id: `live-take-${Date.now().toString(36)}`,
        name: `Live take ${takeDuration.toFixed(2)}s`,
        duration: takeDuration,
        loop: false,
        frames: sourceFrames
      };
      let { motion, budget } = this.fitMotionToActionBudget(take, fps);
      motion = this.motionStudio.loadMotion(motion);
      this.refreshMotionPathPreview(0);
      this.bus.emit('ui:toast', {
        tone: 'good',
        message: `Live take ${motion.frames.length} keys / P2P ${Math.round(budget.networkUsage * 100)}%${captureSource === 'motion-sampler' ? ' / sampled draft pose' : ''}`
      });
      return { motion, budget, capturedFrames: frames.length, captureSource };
    } finally {
      this.liveTakeRecording = false;
    }
  }

  fitMotionToActionBudget(source, frameRate) {
    let motion = resampleMotionToFrameGrid(source, frameRate, 16);
    let budget = analyzeMotionBudget(motion);
    for (let maxFrames = 15; budget.networkUsage > 0.9 && maxFrames >= 4; maxFrames -= 1) {
      const candidate = resampleMotionToFrameGrid(source, frameRate, maxFrames);
      const candidateBudget = analyzeMotionBudget(candidate);
      if (candidateBudget.networkUsage <= budget.networkUsage) {
        motion = candidate;
        budget = candidateBudget;
      }
      if (candidateBudget.networkUsage <= 0.9) break;
    }
    return { motion, budget };
  }

  resetMotionDraft() {
    const motion = this.motionStudio.reset();
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', { tone: 'neutral', message: 'Motion draft reset' });
    return motion;
  }

  polishMotionDraft(presetId = 'subtle-arcs') {
    const preset = getMotionPolishPreset(presetId);
    const motion = this.motionStudio.loadMotion(polishMotion(this.motionStudio.getMotion(), preset.id));
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', { tone: 'good', message: `Motion polish: ${preset.label}` });
    return motion;
  }

  loadBuiltInMotionDraft(emoteId) {
    const template = builtInMotionForEmote(emoteId);
    if (!template) return this.motionStudio.getMotion();
    const motion = this.motionStudio.loadMotion({
      ...template,
      id: `editable-${template.id}`,
      name: `${template.name.replace(/^Built-in /, '')} editable`
    });
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', { tone: 'good', message: `${motion.name} loaded` });
    return motion;
  }

  loadLocomotionMotionDraft(templateId) {
    const template = locomotionMotionForTemplate(templateId);
    if (!template) return this.motionStudio.getMotion();
    const motion = this.motionStudio.loadMotion({
      ...template,
      id: `editable-${template.id}`,
      name: `${template.name.replace(/^Template /, '')} editable`
    });
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', { tone: 'good', message: `${motion.name} loaded` });
    return motion;
  }

  exportMotionDraft() {
    return this.motionStudio.toJson();
  }

  importMotionDraft(text) {
    const motion = this.motionStudio.importJson(text);
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Motion JSON loaded' });
    return motion;
  }

  async importBvhMotionFile(file, frameRate) {
    if (!file || !/\.bvh$/i.test(file.name)) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Select a BVH file' });
      return null;
    }
    if (file.size > PERFORMANCE_BUDGET.maxLocalAssetBytes) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'BVH file is too large' });
      return null;
    }
    const source = importBvhMotion(await file.text(), {
      name: file.name,
      frameRate,
      maxFrames: 16
    });
    let { motion, budget } = this.fitMotionToActionBudget(source, frameRate);
    motion = this.motionStudio.loadMotion(motion);
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', {
      tone: 'good',
      message: `BVH loaded ${motion.frames.length} keys / P2P ${Math.round(budget.networkUsage * 100)}%`
    });
    return { motion, budget };
  }

  async importAnimationAssetFile(file, frameRate) {
    if (!file || !/\.(glb|gltf|vrm|fbx|zip)$/i.test(file.name)) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Select GLB, glTF, VRM, FBX, or ZIP animation asset' });
      return null;
    }
    let loaded = null;
    try {
      loaded = await this.loader.loadLocalModelAsset(file);
      const sourceName = loaded.modelPath && loaded.modelPath !== file.name ? `${file.name}/${loaded.modelPath}` : file.name;
      const clips = loaded.animations || loaded.scene?.animations || [];
      const candidates = clips
        .map((clip, index) => ({ clip, index, score: importedClipScore(clip) }))
        .filter((item) => item.score > 0)
        .sort((a, b) => b.score - a.score);
      const imported = [];
      for (const item of candidates) {
        const source = bakeImportedAnimationClipToMotion({
          clip: item.clip,
          sourceName: file.name,
          frameRate,
          maxFrames: 16
        });
        if (!source) continue;
        let { motion, budget } = this.fitMotionToActionBudget(source, frameRate);
        motion = {
          ...motion,
          id: `${motion.id}-${item.index}`,
          name: `${motion.name}${clips.length > 1 ? ` #${item.index + 1}` : ''}`.slice(0, 48)
        };
        imported.push({
          id: `imported-${Date.now().toString(36)}-${item.index}`,
          sourceName,
          clipName: item.clip.name || `Clip ${item.index + 1}`,
          clipIndex: item.index,
          clipCount: clips.length,
          motion,
          budget,
          importedAt: Date.now()
        });
      }
      if (imported.length) {
        this.importedAnimationMotions = [...imported, ...this.importedAnimationMotions].slice(0, 12);
        const result = this.loadImportedAnimationMotion(imported[0].id, {
          message: `Asset clip shelf: ${imported.length}/${clips.length} usable clips`
        });
        return { ...result, clips: this.listImportedAnimationMotions(), importedCount: imported.length, clipCount: clips.length };
      }
      this.bus.emit('ui:toast', { tone: 'bad', message: clips.length ? 'No humanoid bone tracks found in animation asset' : 'No animation clips found in asset' });
      return null;
    } catch (error) {
      this.bus.emit('ui:toast', { tone: 'bad', message: `Animation import failed: ${error.message}` });
      return null;
    } finally {
      disposeLoadedScene(loaded?.scene);
      loaded?.cleanup?.();
    }
  }

  listImportedAnimationMotions() {
    return this.importedAnimationMotions.map((entry) => ({
      id: entry.id,
      sourceName: entry.sourceName,
      clipName: entry.clipName,
      clipIndex: entry.clipIndex,
      clipCount: entry.clipCount,
      importedAt: entry.importedAt,
      motion: entry.motion,
      budget: {
        actionBytes: entry.budget?.actionBytes || 0,
        networkUsage: entry.budget?.networkUsage || 0
      }
    }));
  }

  loadImportedAnimationMotion(id, options = {}) {
    const entry = this.importedAnimationMotions.find((item) => item.id === id);
    if (!entry) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Imported clip unavailable' });
      return null;
    }
    const motion = this.motionStudio.loadMotion(entry.motion);
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', {
      tone: 'good',
      message: options.message || `Imported clip loaded: ${entry.clipName}`
    });
    return { motion, budget: entry.budget, entry };
  }

  playImportedAnimationMotion(id) {
    const entry = this.importedAnimationMotions.find((item) => item.id === id);
    if (!entry) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Imported clip unavailable' });
      return null;
    }
    const local = this.store.get().localPlayer;
    this.avatars.playEmote(local.id, 'motion', entry.motion.duration, entry.motion);
    this.network.send('emote', { id: 'motion', duration: entry.motion.duration, motion: entry.motion });
    this.emitLocalEffect('motion');
    this.bus.emit('ui:toast', { tone: 'good', message: `Imported clip: ${entry.clipName}` });
    return entry.motion;
  }

  deleteImportedAnimationMotion(id) {
    const before = this.importedAnimationMotions.length;
    this.importedAnimationMotions = this.importedAnimationMotions.filter((entry) => entry.id !== id);
    this.bus.emit('ui:toast', {
      tone: before === this.importedAnimationMotions.length ? 'bad' : 'neutral',
      message: before === this.importedAnimationMotions.length ? 'Imported clip unavailable' : 'Imported clip removed'
    });
    return this.listImportedAnimationMotions();
  }

  listMotionLibrary() {
    return this.motionStudio.listLibrary();
  }

  saveMotionToLibrary() {
    const library = this.motionStudio.saveToLibrary(this.motionStudio.getMotion().name);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Motion saved to library' });
    return library;
  }

  loadMotionFromLibrary(id) {
    const motion = this.motionStudio.loadFromLibrary(id);
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', { tone: 'good', message: 'Motion loaded' });
    return motion;
  }

  playMotionFromLibrary(id) {
    const motion = this.motionStudio.getFromLibrary(id);
    if (!motion) {
      this.bus.emit('ui:toast', { tone: 'bad', message: 'Motion unavailable' });
      return null;
    }
    const local = this.store.get().localPlayer;
    this.avatars.playEmote(local.id, 'motion', motion.duration, motion);
    this.network.send('emote', { id: 'motion', duration: motion.duration, motion });
    this.emitLocalEffect('motion');
    this.bus.emit('ui:toast', { tone: 'good', message: `Motion: ${motion.name}` });
    return motion;
  }

  deleteMotionFromLibrary(id) {
    const library = this.motionStudio.deleteFromLibrary(id);
    this.bus.emit('ui:toast', { tone: 'neutral', message: 'Motion deleted' });
    return library;
  }

  undoMotionDraft() {
    const before = this.motionStudio.getHistoryState();
    const motion = this.motionStudio.undo();
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', {
      tone: before.canUndo ? 'neutral' : 'bad',
      message: before.canUndo ? 'Motion edit undone' : 'Nothing to undo'
    });
    return motion;
  }

  redoMotionDraft() {
    const before = this.motionStudio.getHistoryState();
    const motion = this.motionStudio.redo();
    this.refreshMotionPathPreview(0);
    this.bus.emit('ui:toast', {
      tone: before.canRedo ? 'neutral' : 'bad',
      message: before.canRedo ? 'Motion edit redone' : 'Nothing to redo'
    });
    return motion;
  }

  refreshMotionPathPreview(time = this.motionPathPreviewTime || 0) {
    this.motionPathPreviewTime = Number(time) || 0;
    const settings = this.store.get().settings || {};
    const showPath = Boolean(settings.motionPathPreview);
    const showPoseGhosts = Boolean(settings.motionOnionSkin);
    const enabled = showPath || showPoseGhosts || Boolean(this.ikTargetPreview);
    this.motionPathPreview?.setVisible(enabled);
    if (!enabled || !this.motionPathPreview || !this.avatars) return;
    const motion = this.motionStudio.getMotion();
    const duration = Math.max(0.25, Number(motion.duration) || 2.4);
    const count = Math.min(48, Math.max(12, Math.ceil(duration * 14)));
    const samples = Array.from({ length: count }, (_, index) => {
      const sampleTime = count <= 1 ? 0 : (duration * index) / (count - 1);
      return this.motionPathPoint(sampleMotion(motion, sampleTime).frame);
    });
    const keyframes = motion.frames.map((frame) => this.motionPathPoint(frame));
    const cursorFrame = sampleMotion(motion, this.motionPathPreviewTime).frame;
    const cursor = this.motionPathPoint(cursorFrame);
    this.motionPathPreview.update({
      samples,
      keyframes,
      cursor,
      poseFrames: motion.frames,
      cursorFrame,
      ikTarget: this.ikTargetPreview,
      showPath,
      showPoseGhosts,
      anchor: this.avatars.localObject()
    });
  }

  motionPathPoint(frame = {}) {
    const root = frame.root || {};
    return {
      x: Number(root.x) || 0,
      y: Number(root.y) || 0,
      z: Number(root.z) || 0,
      rotY: Number(root.rotY) || 0,
      time: Number(frame.time) || 0
    };
  }

  queueJump() {
    this.jumpQueued = true;
  }

  setTouchMove(x, y) {
    this.touchMove.set(x, y);
  }

  async createHostOffer() {
    await this.network.host();
    return this.store.get().network.localSignal;
  }

  async createGuestAnswer(signal) {
    await this.network.answer(signal);
    return this.store.get().network.localSignal;
  }

  async acceptAnswer(signal) {
    await this.network.acceptAnswer(signal);
  }

  disconnect() {
    this.network.send('leave', { id: this.store.get().localPlayer.id });
    this.network.disconnect();
    this.store.set((state) => ({ ...state, peers: new Map() }));
    this.chat.system('Disconnected.');
  }

  resetWorld() {
    this.world.resetCoins();
  }

  setRigProfile(profile) {
    this.avatars.setLocalRigProfile(profile);
    this.bus.emit('ui:toast', { tone: 'neutral', message: `Rig profile: ${profile}` });
  }

  setRigTuning(patch) {
    this.avatars.setLocalRigTuning(patch);
  }

  setMaterialMode(mode) {
    const next = this.avatars.setLocalMaterialMode(mode);
    this.bus.emit('ui:toast', { tone: 'neutral', message: `Material: ${next}` });
    return next;
  }

  setRigBoneMap(patch) {
    this.avatars.setLocalRigBoneMap(patch);
    this.bus.emit('ui:toast', { tone: 'neutral', message: 'Rig bone map updated' });
  }

  clearRigBoneMap() {
    this.avatars.clearLocalRigBoneMap();
    this.bus.emit('ui:toast', { tone: 'neutral', message: 'Rig bone overrides cleared' });
  }

  saveRigPreset() {
    const preset = this.avatars.saveLocalRigPreset();
    if (preset) this.bus.emit('ui:toast', { tone: 'good', message: 'Rig preset saved' });
    return preset;
  }

  resetRigPreset() {
    const summary = this.avatars.resetLocalRigPreset();
    if (summary) this.bus.emit('ui:toast', { tone: 'neutral', message: 'Rig preset reset' });
    return summary;
  }

  exportRigPreset() {
    return this.avatars.localRigPresetJson();
  }

  toggleSkeleton(visible) {
    this.avatars.toggleLocalSkeleton(visible);
  }

  toggleRigAxes(visible) {
    this.avatars.toggleLocalRigAxes(visible);
  }

  toggleSkinWeights(visible) {
    this.avatars.toggleLocalSkinWeights(visible);
  }

  getRigSummary() {
    return this.avatars?.localRigSummary();
  }

  emitLocalEffect(kind) {
    this.emitPlayerEffect(this.store.get().localPlayer.id, kind);
  }

  emitPlayerEffect(playerId, kind) {
    if (!kind || kind === 'none') return;
    const object = this.avatars?.objectForPlayer(playerId);
    if (!object) return;
    const position = object.position.clone();
    if (kind === 'trail') {
      this.bus.emit('fx:motionTrail', {
        kind,
        position: position.clone().add(new THREE.Vector3(0, 0.72, 0)),
        rotationY: object.rotation.y,
        intensity: 0.9
      });
      return;
    }
    if (kind === 'impact') {
      this.bus.emit('fx:impact', { kind, position, rotationY: object.rotation.y, intensity: 0.85 });
      return;
    }
    this.bus.emit('fx:ring', { kind, position });
    if (kind !== 'emote') {
      this.bus.emit('fx:burst', { kind, position, count: 7 });
      this.bus.emit('fx:impact', { kind, position, rotationY: object.rotation.y, intensity: 0.72 });
    }
  }

  handleAvatarMotionEvent({ playerId, event }) {
    if (!playerId || !event) return;
    if (event.bubble) this.avatars?.showBubble(playerId, event.bubble);
    if (event.effect && event.effect !== 'none') this.emitPlayerEffect(playerId, event.effect);
  }

  handleAvatarMotionTrail(event = {}) {
    if (!event.position) return;
    this.bus.emit('fx:motionTrail', {
      position: event.position,
      rotationY: event.rotationY || 0,
      intensity: event.intensity || 0.35,
      kind: normalizeEffectKind(event.kind)
    });
  }

  handleAvatarMotionImpact(event = {}) {
    if (!event.position) return;
    this.bus.emit('fx:impact', {
      position: event.position,
      rotationY: event.rotationY || 0,
      intensity: event.intensity || 0.55,
      kind: normalizeEffectKind(event.kind)
    });
  }

  handleAvatarFootstep(event) {
    if (!event?.position) return;
    this.bus.emit('fx:footstep', {
      position: event.position,
      rotationY: event.rotationY || 0,
      side: event.side,
      speed: event.speed || 0
    });
  }
}

function liveTakeSampleTimes(duration, frameRate = 12, maxFrames = 16) {
  const safeDuration = clampNumber(duration, 1.5, 0.25, 4);
  const safeFps = clampNumber(Math.round(frameRate || 12), 12, 4, 60);
  const safeMax = clampNumber(Math.round(maxFrames || 16), 16, 2, 16);
  const frameCount = Math.max(1, Math.ceil(safeDuration * safeFps));
  const stride = Math.max(1, Math.ceil(frameCount / Math.max(1, safeMax - 1)));
  const times = [];
  for (let frame = 0; frame <= frameCount; frame += stride) {
    times.push(roundSeconds(Math.min(safeDuration, frame / safeFps)));
  }
  if (Math.abs(times[times.length - 1] - safeDuration) > 0.001) times.push(roundSeconds(safeDuration));
  const unique = [...new Set(times)].sort((a, b) => a - b);
  while (unique.length > safeMax) unique.splice(Math.max(1, unique.length - 2), 1);
  unique[0] = 0;
  unique[unique.length - 1] = roundSeconds(safeDuration);
  return unique;
}

function waitUntilElapsed(startedAt, seconds) {
  const target = startedAt + Math.max(0, Number(seconds) || 0) * 1000;
  return new Promise((resolve) => {
    setTimeout(resolve, Math.max(0, target - performance.now()));
  });
}

function importedClipScore(clip) {
  if (!clip?.tracks?.length) return 0;
  const quaternionTracks = clip.tracks.filter((track) => /\.quaternion$/.test(track.name)).length;
  const positionTracks = clip.tracks.filter((track) => /\.position$/.test(track.name)).length;
  if (!quaternionTracks) return 0;
  return quaternionTracks * 10 + positionTracks + Math.min(12, Number(clip.duration) || 0);
}

function disposeLoadedScene(scene) {
  scene?.traverse?.((object) => {
    object.geometry?.dispose?.();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.filter(Boolean).forEach((material) => {
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose?.();
      }
      material.dispose?.();
    });
  });
}

function sampleMotionTakeFrames(source, sampleTimes) {
  return sampleTimes.map((time) => {
    const sample = sampleMotion(source, time).frame;
    return {
      ...sample,
      time,
      interpolation: 'linear',
      event: { effect: 'none', bubble: '' },
      root: { ...sample.root },
      pose: clonePlainPose(sample.pose),
      poseMask: [...(sample.poseMask || [])],
      tuning: { ...sample.tuning }
    };
  });
}

function hasActiveMotionPose(frames = []) {
  return frames.some((frame) =>
    MOTION_POSE_KEYS.some((key) => frame.poseMask?.includes(key) || rotationActive(frame.pose?.[key]))
  );
}

function clonePlainPose(pose = {}) {
  return Object.fromEntries(
    MOTION_POSE_KEYS.map((key) => [
      key,
      {
        x: Number(pose?.[key]?.x) || 0,
        y: Number(pose?.[key]?.y) || 0,
        z: Number(pose?.[key]?.z) || 0
      }
    ])
  );
}

function rotationActive(rotation = {}) {
  return Math.abs(Number(rotation.x) || 0) > 0.001 || Math.abs(Number(rotation.y) || 0) > 0.001 || Math.abs(Number(rotation.z) || 0) > 0.001;
}

function roundSeconds(value) {
  return Number((Number(value) || 0).toFixed(3));
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function normalizeEffectKind(kind) {
  if (kind === 'jump' || kind === 'motion') return 'motion';
  if (['trail', 'impact', 'coin', 'switch', 'prop', 'equip', 'near', 'footstep'].includes(kind)) return kind;
  return 'emote';
}
