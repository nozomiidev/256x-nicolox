import { DEFAULT_RIG_TUNING, normalizeBoneMap, normalizeRigTuning } from './RigController.js';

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
    tuning: normalizeRigTuning(DEFAULT_RIG_TUNING, preset.tuning)
  };
}

function canUseStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}
