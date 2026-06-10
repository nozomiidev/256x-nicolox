import { normalizeBoneMap } from './RigController.js';

const STORAGE_PREFIX = '256x:rig-preset:';
const RIG_PRESET_VERSION = 1;

export class RigPresetStore {
  get(assetId) {
    if (!canUseStorage() || !assetId) return null;
    try {
      const raw = localStorage.getItem(this.key(assetId));
      if (!raw) return null;
      return normalizePreset(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  save(assetId, preset) {
    if (!canUseStorage() || !assetId) return null;
    const normalized = normalizePreset(preset);
    const stored = {
      ...normalized,
      version: RIG_PRESET_VERSION,
      updatedAt: new Date().toISOString()
    };
    localStorage.setItem(this.key(assetId), JSON.stringify(stored));
    return stored;
  }

  remove(assetId) {
    if (!canUseStorage() || !assetId) return;
    localStorage.removeItem(this.key(assetId));
  }

  key(assetId) {
    return `${STORAGE_PREFIX}${assetId}`;
  }
}

function normalizePreset(preset = {}) {
  return {
    version: RIG_PRESET_VERSION,
    profile: ['rest', 'a-pose', 'relaxed'].includes(preset.profile) ? preset.profile : 'relaxed',
    boneMap: normalizeBoneMap(preset.boneMap),
    tuning: {
      armDrop: numberOr(preset.tuning?.armDrop, 1),
      armX: numberOr(preset.tuning?.armX, 0.15),
      armY: numberOr(preset.tuning?.armY, 0.95),
      armZ: numberOr(preset.tuning?.armZ, 0.45),
      walkSwing: numberOr(preset.tuning?.walkSwing, 1),
      idle: numberOr(preset.tuning?.idle, 1)
    }
  };
}

function numberOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function canUseStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}
