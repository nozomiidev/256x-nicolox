import * as THREE from 'three';

const DEFAULT_KEYWORDS = {
  idle: ['idle', 'wait', 'stand', 'breath', 'loop'],
  walk: ['walk', 'run', 'move', 'locomotion'],
  wave: ['wave', 'hello', 'greet'],
  clap: ['clap'],
  jump: ['jump', 'hop'],
  sit: ['sit', 'sitting'],
  dance: ['dance'],
  point: ['point']
};

export class ClipAnimationController {
  constructor(root, clips = [], config = {}) {
    this.root = root;
    this.clips = clips;
    this.config = config || {};
    this.mixer = clips.length ? new THREE.AnimationMixer(root) : null;
    this.actions = new Map();
    this.semantic = this.mapSemantics();
    this.current = null;
    this.emoteUntil = 0;
    this.manualPreview = false;
    this.manualUntil = 0;
    this.clock = 0;
  }

  update(dt, locomotion = {}) {
    this.clock += dt;
    this.mixer?.update(dt);
    if (!this.mixer) return this.state();

    if (this.emoteUntil > 0) {
      this.emoteUntil -= dt;
      if (this.emoteUntil > 0) return this.state();
      this.emoteUntil = 0;
    }

    if (this.manualPreview) {
      if (this.manualUntil === Infinity) return this.state();
      this.manualUntil -= dt;
      if (this.manualUntil > 0) return this.state();
      this.manualPreview = false;
      this.manualUntil = 0;
    }

    const locomotionClip = locomotion.moving ? this.semantic.walk : this.semantic.idle;
    if (locomotionClip) this.play(locomotionClip, { loop: true });
    return this.state();
  }

  playEmote(id, duration = 1.2) {
    const clip = this.semantic[id];
    if (!clip) return false;
    this.manualPreview = false;
    this.manualUntil = 0;
    this.play(clip, { loop: false, duration, restart: true });
    this.emoteUntil = Math.min(duration || clip.duration, clip.duration || duration || 1.2);
    return true;
  }

  playDefault() {
    this.manualPreview = false;
    this.manualUntil = 0;
    const clip = this.semantic.idle || this.clips[0];
    if (clip) this.play(clip, { loop: true });
  }

  playByName(name, loop = false) {
    const clip = this.findByText(String(name || ''));
    if (!clip) return false;
    this.playPreview(clip, { loop });
    return true;
  }

  playByIndex(index, loop = false) {
    const clip = this.clips[Number(index)];
    if (!clip) return false;
    this.playPreview(clip, { loop });
    return true;
  }

  clipByIndex(index) {
    return this.clips[Number(index)] || null;
  }

  playPreview(clip, { loop = false } = {}) {
    const action = this.play(clip, { loop, restart: true });
    if (!action) return null;
    this.emoteUntil = 0;
    this.manualPreview = true;
    this.manualUntil = loop ? Infinity : Math.max(0.05, clip.duration || 1);
    return action;
  }

  play(clip, { loop = true, duration = null, restart = false } = {}) {
    if (!this.mixer || !clip) return null;
    if (!restart && this.current?.clip === clip && this.current?.loop === loop) return this.current.action;
    if (this.current?.action) this.current.action.fadeOut(0.14);
    const action = this.actions.get(clip) || this.mixer.clipAction(clip);
    this.actions.set(clip, action);
    action.reset();
    action.enabled = true;
    action.setEffectiveWeight(1);
    action.setEffectiveTimeScale(duration && clip.duration > 0 ? clip.duration / duration : 1);
    action.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
    action.clampWhenFinished = !loop;
    action.fadeIn(0.14).play();
    this.current = { action, clip, loop };
    return action;
  }

  state() {
    const clip = this.current?.clip || null;
    return {
      active: clip?.name || '',
      semantic: this.semanticNameForClip(clip),
      controlsRig: Boolean(clip && clipControlsRig(clip)),
      manualPreview: this.manualPreview,
      manualLoop: this.manualUntil === Infinity,
      manualRemaining: this.manualUntil === Infinity ? null : Number(Math.max(0, this.manualUntil).toFixed(3)),
      clip
    };
  }

  summary() {
    return {
      active: this.current?.clip?.name || '',
      activeSemantic: this.semanticNameForClip(this.current?.clip),
      hasMixer: Boolean(this.mixer),
      clipCount: this.clips.length,
      manualPreview: this.manualPreview,
      manualLoop: this.manualUntil === Infinity,
      manualRemaining: this.manualUntil === Infinity ? null : Number(Math.max(0, this.manualUntil).toFixed(3)),
      mapped: Object.fromEntries(Object.entries(this.semantic).map(([key, clip]) => [key, clip?.name || null])),
      clips: this.clips.map((clip) => ({
        name: clip.name || 'clip',
        duration: Number(clip.duration.toFixed(3)),
        tracks: clip.tracks.length,
        boneTracks: clip.tracks.filter((track) => /\.quaternion$/.test(track.name)).length,
        morphTracks: clip.tracks.filter((track) => /morphTargetInfluences/.test(track.name)).length,
        semantic: this.semanticNameForClip(clip)
      }))
    };
  }

  dispose() {
    this.mixer?.stopAllAction();
    this.actions.clear();
  }

  mapSemantics() {
    const semantic = {};
    const aliases = mergeKeywords(DEFAULT_KEYWORDS, this.config.aliases);
    for (const [key, keywords] of Object.entries(aliases)) {
      semantic[key] = this.findByKeywords(keywords);
    }
    if (!semantic.idle && this.clips.length === 1) semantic.idle = this.clips[0];
    return semantic;
  }

  findByKeywords(keywords) {
    return this.clips.find((clip) => {
      const name = normalize(clip.name);
      return keywords.some((keyword) => name.includes(normalize(keyword)));
    });
  }

  findByText(text) {
    const needle = normalize(text);
    if (!needle) return null;
    return this.clips.find((clip) => normalize(clip.name).includes(needle)) || null;
  }

  semanticNameForClip(clip) {
    if (!clip) return '';
    const entry = Object.entries(this.semantic).find(([, value]) => value === clip);
    return entry?.[0] || '';
  }
}

function mergeKeywords(base, aliases = {}) {
  const merged = Object.fromEntries(Object.entries(base).map(([key, value]) => [key, [...value]]));
  for (const [key, value] of Object.entries(aliases || {})) {
    const entries = Array.isArray(value) ? value : [value];
    merged[key] = [...entries.map(String), ...(merged[key] || [])];
  }
  return merged;
}

function clipControlsRig(clip) {
  return clip.tracks.some((track) => /\.quaternion$/.test(track.name));
}

function normalize(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9ぁ-んァ-ン一-龥ー]/g, '');
}
