import { MANIFESTS } from '../config/constants.js';

export class AssetRegistry {
  constructor({ store, bus }) {
    this.store = store;
    this.bus = bus;
    this.avatars = new Map();
    this.emotes = new Map();
    this.worlds = new Map();
    this.tempAssets = new Map();
  }

  async load() {
    const [avatars, emotes, worlds] = await Promise.all([
      this.fetchJson(MANIFESTS.avatars),
      this.fetchJson(MANIFESTS.emotes),
      this.fetchJson(MANIFESTS.worlds)
    ]);
    avatars.forEach((asset) => this.avatars.set(asset.id, asset));
    emotes.forEach((asset) => this.emotes.set(asset.id, asset));
    worlds.forEach((asset) => this.worlds.set(asset.id, asset));
    this.store.set((state) => ({
      ...state,
      assets: { ...state.assets, avatars, emotes, worlds }
    }));
  }

  async fetchJson(path) {
    const response = await fetch(this.resolve(path), { cache: 'no-cache' });
    if (!response.ok) throw new Error(`Failed to load ${path}: ${response.status}`);
    return response.json();
  }

  resolve(path) {
    if (!path) return null;
    if (/^(blob:|https?:|data:)/.test(path)) return path;
    return `${import.meta.env.BASE_URL}${path}`.replace(/([^:]\/)\/+/g, '$1');
  }

  getAvatar(id) {
    return this.tempAssets.get(id) || this.avatars.get(id) || [...this.avatars.values()][0];
  }

  getWorld(id) {
    return this.worlds.get(id) || [...this.worlds.values()][0];
  }

  getEmote(id) {
    return this.emotes.get(id);
  }

  registerTemporaryAvatar(file, objectUrl, options = {}) {
    const id = `local-${Date.now().toString(36)}`;
    const format = options.format || file.name.split('.').pop().toLowerCase();
    const name = options.name || file.name.replace(/\.(glb|gltf|vrm|fbx)$/i, '');
    const asset = {
      id,
      name,
      type: 'avatar',
      format,
      url: objectUrl,
      author: 'Local drop',
      license: 'Local session only',
      source: options.source || 'local-file',
      tags: ['local', 'temporary', ...(options.tags || [])],
      thumbnail: null,
      scale: 1,
      rotationOffset: [0, 0, 0],
      positionOffset: [0, 0, 0],
      capabilities: ['procedural-emotes', 'nameplate', 'bubble', 'bounds'],
      emotes: ['wave', 'clap', 'jump', 'sit', 'dance', 'point'],
      polycount: null,
      textureSize: null,
      files: options.files || [file.name],
      material: { baseColor: '#e7c66a', accentColor: '#2f3142' },
      rig: {
        profile: 'relaxed',
        tuning: {
          armDrop: 1,
          armX: 0.15,
          armY: 0.95,
          armZ: 0.45,
          walkSwing: 1,
          walkStride: 1,
          kneeLift: 1,
          footRoll: 1,
          hipBounce: 1,
          bodyLean: 1,
          idle: 1
        }
      },
      conversionNotes: options.conversionNotes || 'Loaded from a local browser object URL. Not persisted.',
      redistribution: 'Not redistributed.',
      notes: 'Temporary avatar disappears on reload.'
    };
    this.tempAssets.set(id, asset);
    this.store.set((state) => ({
      ...state,
      assets: {
        ...state.assets,
        avatars: [...state.assets.avatars, asset]
      }
    }));
    this.bus.emit('assets:temporary-avatar', asset);
    return asset;
  }
}
