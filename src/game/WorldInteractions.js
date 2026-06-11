import * as THREE from 'three';

export class WorldInteractions {
  constructor({ renderer, physics, bus, store, network, avatars, loader, registry, getLocalBody = null }) {
    this.renderer = renderer;
    this.physics = physics;
    this.bus = bus;
    this.store = store;
    this.network = network;
    this.avatars = avatars;
    this.loader = loader;
    this.registry = registry;
    this.getLocalBody = getLocalBody || (() => null);
    this.coins = new Map();
    this.objects = new Map();
    this.switchState = false;
    this.proximityShown = false;
    this.bus.on('world:click', (event) => this.handleClick(event));
    this.bus.on('network:message', (message) => this.handleNetwork(message));
  }

  async initWorld() {
    this.addSwitch();
    this.addCoins();
    this.addProximityMarker();
    this.addManifestObjects();
    await this.addManifestProps();
  }

  addManifestObjects() {
    const world = this.registry.getWorld(this.store.get().assets.selectedWorldId);
    for (const spec of world?.objects || []) {
      const object = createPrimitiveObject(spec);
      if (!object) continue;
      object.name = spec.name || spec.id;
      object.position.set(...(spec.position || [0, 0, 0]));
      object.rotation.set(...(spec.rotation || [0, 0, 0]));
      object.castShadow = true;
      object.receiveShadow = true;
      this.renderer.add(object);
      this.objects.set(spec.id, {
        spec,
        object,
        colorIndex: 0,
        basePosition: object.position.clone(),
        baseRotation: object.rotation.clone(),
        baseScale: object.scale.clone(),
        triggerCooldownMs: Math.max(120, Number(spec.trigger?.cooldownMs) || 1000),
        lastLocalTriggerAt: -Infinity,
        lastActivatedAt: -Infinity
      });
      if (spec.interaction?.action) {
        this.renderer.registerInteractable(object, {
          id: spec.id,
          action: spec.interaction.action,
          kind: 'manifest-object'
        });
      }
      if (spec.physics?.solid && spec.physics?.type === 'box') {
        this.physics.addStaticBox(spec.position || [0, 0, 0], spec.size || [1, 1, 1], spec.id);
      }
    }
  }

  async addManifestProps() {
    const world = this.registry.getWorld(this.store.get().assets.selectedWorldId);
    const props = world?.props || [];
    for (const prop of props) {
      try {
        const loaded = await this.loader.loadModel(prop);
        const object = loaded.scene;
        object.name = prop.name;
        object.position.set(...(prop.positionOffset || [0, 0, 0]));
        object.scale.setScalar(prop.scale || 1);
        object.rotation.set(...(prop.rotationOffset || [0, 0, 0]));
        this.renderer.add(object);
        this.renderer.registerInteractable(object, { id: prop.id, action: 'inspect', kind: 'prop' });
      } catch (error) {
        this.bus.emit('ui:toast', { tone: 'bad', message: `Prop failed: ${prop.name}` });
        console.warn(error);
      }
    }
  }

  addSwitch() {
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(1.2, 0.22, 1.2),
      new THREE.MeshStandardMaterial({ color: '#3d405b', roughness: 0.8 })
    );
    base.position.set(-3.3, 0.11, 2.7);
    base.castShadow = true;
    base.receiveShadow = true;
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.25, 0.85, 0.25),
      new THREE.MeshStandardMaterial({ color: '#e76f51', roughness: 0.7 })
    );
    lever.position.set(-3.3, 0.65, 2.7);
    lever.castShadow = true;
    const group = new THREE.Group();
    group.name = 'SyncSwitch';
    group.add(base, lever);
    group.userData.lever = lever;
    this.switchObject = group;
    this.renderer.add(group);
    this.renderer.registerInteractable(group, { id: 'sync-switch', action: 'toggle', kind: 'switch' });
    this.physics.addStaticBox([-3.3, 0.2, 2.7], [1.2, 0.4, 1.2], 'switch');
  }

  addCoins() {
    const material = new THREE.MeshStandardMaterial({
      color: '#f4d35e',
      emissive: '#8a6f00',
      emissiveIntensity: 0.15,
      roughness: 0.55
    });
    const positions = [
      [-5, 0.45, -1],
      [-1.5, 0.45, -4.2],
      [2.2, 0.45, 4.7],
      [5.5, 0.45, 0.5],
      [0.6, 0.45, 6.4]
    ];
    positions.forEach((position, index) => {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 12), material.clone());
      coin.name = `Coin:${index}`;
      coin.position.set(...position);
      coin.rotation.x = Math.PI / 2;
      coin.castShadow = true;
      coin.userData.coinId = `coin-${index}`;
      this.coins.set(coin.userData.coinId, coin);
      this.renderer.add(coin);
      this.renderer.registerInteractable(coin, { id: coin.userData.coinId, action: 'collect', kind: 'coin' });
    });
  }

  addProximityMarker() {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 1.1, 1.5),
      new THREE.MeshStandardMaterial({ color: '#2a9d8f', roughness: 0.82 })
    );
    sign.position.set(0, 0.55, -5.9);
    sign.castShadow = true;
    sign.receiveShadow = true;
    this.renderer.add(sign);
    this.physics.addStaticBox([0, 0.55, -5.9], [0.1, 1.1, 1.5], 'sign');
  }

  update(dt) {
    for (const coin of this.coins.values()) {
      coin.rotation.z += dt * 2.5;
      coin.position.y = 0.45 + Math.sin(performance.now() * 0.003 + coin.position.x) * 0.08;
    }
    this.updateManifestObjectAnimation(dt);
    const local = this.avatars.localObject();
    if (!local) return;
    if (!this.proximityShown && local.position.distanceTo(new THREE.Vector3(0, 0, -5.9)) < 1.7) {
      this.proximityShown = true;
      this.bus.emit('ui:toast', { tone: 'good', message: '256fes plaza trigger' });
      this.bus.emit('fx:ring', { kind: 'near', position: local.position });
      this.network.send('interaction', { id: 'plaza-sign', action: 'near', value: true });
    }
    for (const [id, coin] of this.coins) {
      if (coin.visible && local.position.distanceTo(coin.position) < 0.75) {
        this.collectCoin(id, true);
      }
    }
    this.updateManifestObjectTriggers(local.position);
  }

  handleClick({ interaction }) {
    if (interaction.kind === 'switch') this.toggleSwitch(true);
    if (interaction.kind === 'coin') this.collectCoin(interaction.id, true);
    if (interaction.kind === 'manifest-object') this.handleManifestObject(interaction.id, true);
    if (interaction.kind === 'prop') {
      this.bus.emit('ui:toast', { tone: 'neutral', message: 'Free LP Fishbowl / SkywolfGameStudios' });
      this.bus.emit('fx:ring', { kind: 'prop', position: this.avatars.localObject()?.position || [0, 0, 0] });
      this.network.send('interaction', { id: interaction.id, action: 'inspect', value: Date.now() });
    }
  }

  listActionTargets() {
    const targets = [
      { id: 'none', name: 'No world action', action: 'none', type: 'none' },
      { id: 'sync-switch', name: 'Sync Switch', action: 'toggle', type: 'switch' }
    ];
    for (const [id, entry] of this.objects) {
      const action = entry.spec.interaction?.action;
      if (!action) continue;
      targets.push({
        id,
        name: entry.spec.name || id,
        action,
        type: entry.spec.type || 'worldObject'
      });
    }
    for (const id of this.coins.keys()) {
      targets.push({ id, name: id.replace('-', ' '), action: 'collect', type: 'coin' });
    }
    return targets;
  }

  runActionTarget({ targetId = 'none', action = 'auto', announce = true } = {}) {
    const id = String(targetId || 'none');
    const requestedAction = String(action || 'auto');
    if (id === 'none') return { ok: false, reason: 'none' };
    if (id === 'sync-switch' && ['auto', 'toggle'].includes(requestedAction)) {
      this.toggleSwitch(announce);
      return { ok: true, id, action: 'toggle' };
    }
    if (this.coins.has(id) && ['auto', 'collect'].includes(requestedAction)) {
      this.collectCoin(id, announce);
      return { ok: true, id, action: 'collect' };
    }
    if (this.objects.has(id)) {
      const ok = this.handleManifestObject(id, announce, requestedAction);
      return { ok, id, action: ok ? requestedAction : 'unsupported' };
    }
    return { ok: false, id, reason: 'missing-target' };
  }

  toggleSwitch(announce = false) {
    this.switchState = !this.switchState;
    const lever = this.switchObject.userData.lever;
    lever.rotation.z = this.switchState ? -0.65 : 0.65;
    lever.material.color.set(this.switchState ? '#2a9d8f' : '#e76f51');
    this.renderer.scene.background.set(this.switchState ? '#f1faee' : '#94d2bd');
    const switchPosition = lever.getWorldPosition(new THREE.Vector3());
    this.bus.emit('fx:ring', { kind: 'switch', position: switchPosition });
    this.bus.emit('fx:burst', { kind: 'switch', position: switchPosition, count: 10 });
    if (announce) {
      this.network.send('gameEvent', { id: 'sync-switch', action: 'toggle', value: this.switchState });
    }
  }

  collectCoin(id, announce = false) {
    const coin = this.coins.get(id);
    if (!coin?.visible) return;
    const position = coin.position.clone();
    coin.visible = false;
    this.store.set((state) => ({ ...state, score: state.score + 1 }));
    this.bus.emit('ui:toast', { tone: 'good', message: '+1 coin' });
    this.bus.emit('fx:burst', { kind: 'coin', position, count: 12 });
    this.bus.emit('fx:ring', { kind: 'coin', position });
    if (announce) this.network.send('gameEvent', { id, action: 'collect', value: true });
  }

  handleManifestObject(id, announce = false, actionOverride = 'auto') {
    const entry = this.objects.get(id);
    if (!entry) return false;
    const nativeAction = entry.spec.interaction?.action;
    const action = actionOverride && actionOverride !== 'auto' ? actionOverride : nativeAction;
    if (action !== nativeAction) return false;
    if (action === 'color-cycle') {
      const next = (entry.colorIndex + 1) % Math.max(1, entry.spec.colors?.length || 1);
      this.applyManifestObjectColor(id, next);
      if (announce) this.network.send('gameEvent', { id, action: 'manifest-color', value: next });
      return true;
    }
    if (action === 'message') {
      this.bus.emit('ui:toast', { tone: 'neutral', message: entry.spec.interaction.message || entry.spec.name || id });
      this.bus.emit('fx:ring', { kind: 'prop', position: entry.object.position });
      if (announce) this.network.send('interaction', { id, action: 'message', value: Date.now() });
      return true;
    }
    if (action === 'jump-pad') {
      this.activateJumpPad(id, announce);
      return true;
    }
    return false;
  }

  applyManifestObjectColor(id, colorIndex = 0) {
    const entry = this.objects.get(id);
    if (!entry) return;
    const colors = entry.spec.colors?.length ? entry.spec.colors : [entry.spec.color || '#e9c46a'];
    entry.colorIndex = Math.abs(Number(colorIndex) || 0) % colors.length;
    const material = Array.isArray(entry.object.material) ? entry.object.material[0] : entry.object.material;
    material?.color?.set(colors[entry.colorIndex]);
    this.bus.emit('fx:ring', { kind: 'switch', position: entry.object.position });
    this.bus.emit('fx:burst', { kind: 'switch', position: entry.object.position, count: 8 });
  }

  updateManifestObjectTriggers(localPosition) {
    const now = performance.now();
    for (const [id, entry] of this.objects) {
      const action = entry.spec.interaction?.action;
      const trigger = entry.spec.trigger;
      if (action !== 'jump-pad' || trigger?.type !== 'proximity') continue;
      const radius = Math.max(0.1, Number(trigger.radius) || 0.9);
      if (localPosition.distanceTo(entry.object.position) > radius) continue;
      if (now - entry.lastLocalTriggerAt < entry.triggerCooldownMs) continue;
      entry.lastLocalTriggerAt = now;
      this.activateJumpPad(id, true);
    }
  }

  updateManifestObjectAnimation() {
    const now = performance.now();
    for (const entry of this.objects.values()) {
      this.updateManifestObjectMotion(entry, now * 0.001);
      if (entry.spec.interaction?.action !== 'jump-pad') continue;
      const elapsed = now - entry.lastActivatedAt;
      const burst = elapsed >= 0 && elapsed < 520 ? Math.sin((1 - elapsed / 520) * Math.PI) : 0;
      const idle = 1 + Math.sin(now * 0.004 + entry.object.position.x) * 0.025;
      entry.object.scale.set(
        entry.baseScale.x * (idle + burst * 0.16),
        entry.baseScale.y * (1 + burst * 0.35),
        entry.baseScale.z * (idle + burst * 0.16)
      );
      const material = Array.isArray(entry.object.material) ? entry.object.material[0] : entry.object.material;
      if (material?.emissiveIntensity !== undefined) {
        material.emissiveIntensity = 0.22 + burst * 1.4;
      }
    }
  }

  updateManifestObjectMotion(entry, timeSeconds) {
    const motion = entry.spec.motion;
    if (motion?.type !== 'oscillate') return;
    const axis = new THREE.Vector3(...(motion.axis || [1, 0, 0]));
    if (axis.lengthSq() === 0) axis.set(1, 0, 0);
    axis.normalize();
    const distance = Math.max(0, Number(motion.distance) || 1);
    const period = Math.max(0.5, Number(motion.period) || 4);
    const phase = Number(motion.phase) || 0;
    const offset = Math.sin((timeSeconds / period + phase) * Math.PI * 2) * distance;
    entry.object.position.copy(entry.basePosition).addScaledVector(axis, offset);
    if (motion.rotateY) {
      entry.object.rotation.y = entry.baseRotation.y + Math.sin((timeSeconds / period + phase) * Math.PI * 2) * Number(motion.rotateY);
    }
    if (entry.spec.physics?.solid && entry.spec.physics?.type === 'box') {
      this.physics.updateStaticBox(entry.spec.id, entry.object.position.toArray(), entry.spec.size || [1, 1, 1]);
    }
  }

  activateJumpPad(id, announce = false) {
    const entry = this.objects.get(id);
    if (!entry) return;
    const strength = THREE.MathUtils.clamp(Number(entry.spec.interaction?.strength) || 10.5, 3, 18);
    const body = this.getLocalBody();
    if (body) this.physics.launchPlayer(body, [0, strength, 0], id);
    this.showJumpPadFx(id, announce);
    if (announce) {
      this.bus.emit('ui:toast', { tone: 'good', message: entry.spec.interaction?.message || `${entry.spec.name || id} launch` });
      this.network.send('gameEvent', { id, action: 'jump-pad', value: { strength, at: Date.now() } });
    }
  }

  showJumpPadFx(id) {
    const entry = this.objects.get(id);
    if (!entry) return;
    entry.lastActivatedAt = performance.now();
    const position = entry.object.position.clone();
    position.y += Math.max(0.12, Number(entry.spec.height) || Number(entry.spec.size?.[1]) || 0.2);
    this.bus.emit('fx:ring', { kind: 'motion', position });
    this.bus.emit('fx:burst', { kind: 'switch', position, count: 16 });
  }

  handleNetwork(message) {
    if (message.type !== 'gameEvent') return;
    const { id, action, value } = message.payload;
    if (id === 'sync-switch' && action === 'toggle') {
      if (this.switchState !== Boolean(value)) this.toggleSwitch(false);
    }
    if (action === 'collect') {
      const coin = this.coins.get(id);
      if (coin) {
        const position = coin.position.clone();
        coin.visible = false;
        this.bus.emit('fx:burst', { kind: 'coin', position, count: 8 });
      }
    }
    if (action === 'manifest-color') this.applyManifestObjectColor(id, value);
    if (action === 'jump-pad') this.showJumpPadFx(id);
  }

  resetCoins() {
    for (const coin of this.coins.values()) coin.visible = true;
    this.store.set((state) => ({ ...state, score: 0 }));
  }
}

function createPrimitiveObject(spec) {
  const color = spec.color || '#e9c46a';
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: Number(spec.roughness) || 0.78,
    metalness: Number(spec.metalness) || 0,
    emissive: spec.emissive || '#000000',
    emissiveIntensity: Number(spec.emissiveIntensity) || 0
  });
  if (spec.primitive === 'box') {
    const size = spec.size || [1, 1, 1];
    return new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), material);
  }
  if (spec.primitive === 'cylinder') {
    const radius = Number(spec.radius) || 0.5;
    const height = Number(spec.height) || 0.2;
    const segments = Number(spec.segments) || 12;
    return new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), material);
  }
  return null;
}
