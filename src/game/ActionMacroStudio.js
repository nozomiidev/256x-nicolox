import { normalizeHeldItemId } from '../avatars/AttachmentController.js';
import { normalizeMotion } from '../emotes/MotionStudio.js';
import { sanitizeText } from '../utils/sanitize.js';

const STORAGE_KEY = '256x:action-macros';
const ACTION_VERSION = 1;
const EFFECTS = new Set(['emote', 'motion', 'trail', 'impact', 'equip', 'coin', 'switch', 'prop', 'near']);
const EMOTES = new Set(['wave', 'clap', 'jump', 'sit', 'dance', 'point', 'motion']);
const WORLD_ACTIONS = new Set(['none', 'auto', 'toggle', 'color-cycle', 'message', 'jump-pad', 'collect']);

export class ActionMacroStudio {
  list() {
    return loadMacros();
  }

  save(action) {
    const macro = normalizeActionMacro(action);
    const library = loadMacros().filter((item) => item.id !== macro.id);
    library.unshift({ ...macro, savedAt: Date.now() });
    saveMacros(library.slice(0, 16));
    return loadMacros();
  }

  delete(id) {
    const library = loadMacros().filter((item) => item.id !== id);
    saveMacros(library);
    return loadMacros();
  }

  get(id) {
    return loadMacros().find((item) => item.id === id) || null;
  }
}

export function createActionMacroDraft({
  name,
  motion,
  emoteId = 'motion',
  effect = 'motion',
  heldItemId = 'none',
  bubble = '',
  worldTargetId = 'none',
  worldAction = 'none'
}) {
  const normalizedMotion = motion ? normalizeMotion(motion) : null;
  return normalizeActionMacro({
    id: `action-${Date.now().toString(36)}`,
    name,
    emoteId,
    duration: normalizedMotion?.duration || 1.35,
    motion: normalizedMotion,
    effect,
    heldItemId,
    bubble,
    worldTargetId,
    worldAction
  });
}

export function normalizeActionMacro(action = {}) {
  const emoteId = EMOTES.has(action.emoteId) ? action.emoteId : action.motion ? 'motion' : 'wave';
  const motion = action.motion ? normalizeMotion(action.motion) : null;
  return {
    version: ACTION_VERSION,
    id: cleanId(action.id || `action-${Date.now().toString(36)}`),
    name: sanitizeText(action.name || 'Action macro', 48) || 'Action macro',
    emoteId,
    duration: clampNumber(action.duration, motion?.duration || 1.35, 0.25, 12),
    motion,
    effect: EFFECTS.has(action.effect) ? action.effect : emoteId === 'motion' ? 'motion' : 'emote',
    heldItemId: normalizeHeldItemId(action.heldItemId || 'none'),
    bubble: sanitizeText(action.bubble || '', 96),
    worldTargetId: normalizeWorldTargetId(action.worldTargetId),
    worldAction: WORLD_ACTIONS.has(action.worldAction) ? action.worldAction : 'none',
    savedAt: Number(action.savedAt) || 0
  };
}

function normalizeWorldTargetId(value) {
  const cleaned = cleanId(value || 'none');
  return cleaned === 'none' ? 'none' : cleaned;
}

function loadMacros() {
  if (!canUseStorage()) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((macro) => normalizeActionMacro(macro))
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, 16);
  } catch {
    return [];
  }
}

function saveMacros(macros) {
  if (!canUseStorage()) return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(macros.map((macro) => normalizeActionMacro(macro))));
}

function cleanId(value) {
  return String(value || 'action').replace(/[^a-z0-9_-]/gi, '-').slice(0, 64) || 'action';
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function canUseStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}
