import { DEFAULT_RIG_TUNING, normalizeRigTuning } from '../avatars/RigController.js';

const STORAGE_KEY = '256x:motion-draft';
const LIBRARY_KEY = '256x:motion-library';
const MOTION_VERSION = 1;
const MOTION_FRAME_LIMIT = 16;
export const MOTION_INTERPOLATION_MODES = ['smooth', 'linear', 'ease-in', 'ease-out', 'hold', 'snap'];
export const MOTION_EVENT_EFFECTS = ['none', 'emote', 'motion', 'trail', 'impact', 'equip', 'coin', 'switch', 'prop', 'near'];
export const DEFAULT_MOTION_TRANSITION = {
  fadeIn: 0.12,
  fadeOut: 0.18
};

export const DEFAULT_ROOT_POSE = {
  x: 0,
  y: 0,
  z: 0,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  scale: 1
};

export const MOTION_POSE_KEYS = [
  'hips',
  'spine',
  'head',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot'
];

const DEFAULT_BONE_POSE = Object.fromEntries(MOTION_POSE_KEYS.map((key) => [key, { x: 0, y: 0, z: 0 }]));
const POSE_EPSILON = 0.001;

export class MotionStudio {
  constructor() {
    this.undoStack = [];
    this.redoStack = [];
    this.historyLimit = 32;
    this.motion = this.load() || createDefaultMotion();
  }

  getMotion() {
    return normalizeMotion(this.motion);
  }

  setMotion(patch = {}) {
    const previous = this.captureHistory();
    this.motion = normalizeMotion({ ...this.motion, ...patch });
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  loadMotion(motion) {
    const previous = this.captureHistory();
    this.motion = normalizeMotion(motion);
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  addFrame(frame) {
    const previous = this.captureHistory();
    const motion = this.getMotion();
    motion.frames.push(normalizeFrame(frame, motion.duration));
    motion.frames.sort((a, b) => a.time - b.time);
    this.motion = normalizeMotion(motion);
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  updateFrame(index, frame) {
    const previous = this.captureHistory();
    const motion = this.getMotion();
    if (!motion.frames[index]) return motion;
    motion.frames[index] = normalizeFrame(frame, motion.duration);
    motion.frames.sort((a, b) => a.time - b.time);
    this.motion = normalizeMotion(motion);
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  duplicateFrame(index) {
    const previous = this.captureHistory();
    const motion = this.getMotion();
    const source = motion.frames[index];
    if (!source || motion.frames.length >= 16) return { motion, index, added: false };
    const copy = normalizeFrame(
      {
        ...source,
        root: { ...source.root },
        pose: clonePose(source.pose),
        poseMask: [...(source.poseMask || [])],
        tuning: { ...source.tuning },
        event: { ...source.event },
        time: nextFrameTime(motion, source.time)
      },
      motion.duration
    );
    motion.frames.push(copy);
    motion.frames.sort((a, b) => a.time - b.time);
    this.motion = normalizeMotion(motion);
    this.recordHistory(previous);
    this.save();
    const next = this.getMotion();
    return { motion: next, index: findFrameIndex(next.frames, copy), added: true };
  }

  removeFrame(index) {
    const previous = this.captureHistory();
    const motion = this.getMotion();
    if (motion.frames.length <= 1) return motion;
    motion.frames.splice(index, 1);
    this.motion = normalizeMotion(motion);
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  bakeToFrameGrid(frameRate = 12) {
    const previous = this.captureHistory();
    this.motion = resampleMotionToFrameGrid(this.getMotion(), frameRate);
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  reset() {
    const previous = this.captureHistory();
    this.motion = createDefaultMotion();
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  toJson() {
    return JSON.stringify(this.getMotion(), null, 2);
  }

  importJson(text) {
    const parsed = JSON.parse(String(text || ''));
    return this.loadMotion(parsed);
  }

  listLibrary() {
    return loadMotionLibrary();
  }

  getFromLibrary(id) {
    return loadMotionLibrary().find((item) => item.id === id) || null;
  }

  saveToLibrary(name = '') {
    const motion = normalizeMotion({
      ...this.getMotion(),
      id: `motion-${Date.now().toString(36)}`,
      name: String(name || this.motion.name || 'Saved motion').slice(0, 48)
    });
    const library = loadMotionLibrary().filter((item) => item.id !== motion.id);
    library.unshift({ ...motion, savedAt: Date.now() });
    saveMotionLibrary(library.slice(0, 12));
    return this.listLibrary();
  }

  loadFromLibrary(id) {
    const motion = this.getFromLibrary(id);
    if (!motion) return this.getMotion();
    const previous = this.captureHistory();
    this.motion = normalizeMotion(motion);
    this.recordHistory(previous);
    this.save();
    return this.getMotion();
  }

  deleteFromLibrary(id) {
    const library = loadMotionLibrary().filter((item) => item.id !== id);
    saveMotionLibrary(library);
    return this.listLibrary();
  }

  load() {
    if (!canUseStorage()) return null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? normalizeMotion(JSON.parse(raw)) : null;
    } catch {
      return null;
    }
  }

  save() {
    if (!canUseStorage()) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.getMotion()));
  }

  getHistoryState() {
    return {
      undo: this.undoStack.length,
      redo: this.redoStack.length,
      canUndo: this.undoStack.length > 0,
      canRedo: this.redoStack.length > 0
    };
  }

  undo() {
    if (!this.undoStack.length) return this.getMotion();
    const current = this.captureHistory();
    const previous = this.undoStack.pop();
    this.redoStack.push(current);
    this.trimHistory(this.redoStack);
    this.motion = normalizeMotion(previous);
    this.save();
    return this.getMotion();
  }

  redo() {
    if (!this.redoStack.length) return this.getMotion();
    const current = this.captureHistory();
    const next = this.redoStack.pop();
    this.undoStack.push(current);
    this.trimHistory(this.undoStack);
    this.motion = normalizeMotion(next);
    this.save();
    return this.getMotion();
  }

  captureHistory() {
    return normalizeMotion(this.motion);
  }

  recordHistory(previous) {
    if (!previous || motionSignature(previous) === motionSignature(this.motion)) return;
    this.undoStack.push(normalizeMotion(previous));
    this.trimHistory(this.undoStack);
    this.redoStack = [];
  }

  trimHistory(stack) {
    while (stack.length > this.historyLimit) stack.shift();
  }
}

export function createDefaultMotion() {
  return normalizeMotion({
    version: MOTION_VERSION,
    id: 'local-keyframe-motion',
    name: 'Local keyframe motion',
    duration: 2.4,
    loop: false,
    transition: { ...DEFAULT_MOTION_TRANSITION },
    frames: [
      {
        time: 0,
        profile: 'relaxed',
        interpolation: 'smooth',
        event: { effect: 'none', bubble: '' },
        root: { ...DEFAULT_ROOT_POSE },
        pose: clonePose(DEFAULT_BONE_POSE),
        tuning: tuning({ walkSwing: 0.5 })
      },
      {
        time: 1.2,
        profile: 'relaxed',
        interpolation: 'ease-out',
        event: { effect: 'motion', bubble: '' },
        root: { ...DEFAULT_ROOT_POSE, y: 0.18, rotY: 0.55, rotZ: 0.18, scale: 1.04 },
        pose: {
          ...clonePose(DEFAULT_BONE_POSE),
          head: { x: -0.08, y: 0.28, z: 0.06 },
          spine: { x: 0, y: 0, z: 0.18 },
          leftUpperArm: { x: -0.9, y: 0.35, z: 0.5 },
          rightUpperArm: { x: -1.15, y: -0.35, z: -0.62 }
        },
        tuning: tuning({ armDrop: 1.2, armX: -0.15, armY: 1.25, armZ: 0.7, walkSwing: 1.2, hipBounce: 1.2, idle: 1.2 })
      },
      {
        time: 2.4,
        profile: 'relaxed',
        interpolation: 'smooth',
        event: { effect: 'none', bubble: '' },
        root: { ...DEFAULT_ROOT_POSE },
        pose: clonePose(DEFAULT_BONE_POSE),
        tuning: tuning({ walkSwing: 0.5 })
      }
    ]
  });
}

export function normalizeMotion(motion = {}) {
  const duration = clampNumber(motion.duration, 2.4, 0.25, 12);
  const frames = Array.isArray(motion.frames) ? motion.frames : [];
  const normalizedFrames = frames.map((frame) => normalizeFrame(frame, duration)).sort((a, b) => a.time - b.time);
  if (!normalizedFrames.length) normalizedFrames.push(normalizeFrame({ time: 0 }, duration));
  return {
    version: MOTION_VERSION,
    id: cleanId(motion.id || 'local-keyframe-motion'),
    name: String(motion.name || 'Local keyframe motion').slice(0, 48),
    duration,
    loop: Boolean(motion.loop),
    transition: normalizeTransition(motion.transition),
    frames: normalizedFrames.slice(0, MOTION_FRAME_LIMIT)
  };
}

export function resampleMotionToFrameGrid(motion = {}, frameRate = 12, maxFrames = MOTION_FRAME_LIMIT) {
  const normalized = normalizeMotion(motion);
  const duration = Math.max(0.25, Number(normalized.duration) || 2.4);
  const times = frameGridTimes(duration, frameRate, maxFrames);
  const frames = times.map((time) => {
    const sample = sampleMotion(normalized, time).frame;
    return normalizeFrame(
      {
        ...sample,
        time,
        interpolation: 'linear',
        event: { effect: 'none', bubble: '' },
        root: { ...sample.root },
        pose: clonePose(sample.pose),
        poseMask: [...(sample.poseMask || [])],
        tuning: { ...sample.tuning }
      },
      duration
    );
  });
  preserveFrameEvents(normalized.frames, frames);
  return normalizeMotion({
    ...normalized,
    frames
  });
}

export function normalizeFrame(frame = {}, duration = 2.4) {
  return {
    time: clampNumber(frame.time, 0, 0, duration),
    profile: ['rest', 'a-pose', 'relaxed'].includes(frame.profile) ? frame.profile : 'relaxed',
    interpolation: normalizeInterpolation(frame.interpolation),
    event: normalizeFrameEvent(frame.event),
    root: {
      x: clampNumber(frame.root?.x, 0, -2, 2),
      y: clampNumber(frame.root?.y, 0, -1, 2),
      z: clampNumber(frame.root?.z, 0, -2, 2),
      rotX: clampNumber(frame.root?.rotX, 0, -2, 2),
      rotY: clampNumber(frame.root?.rotY, 0, -Math.PI * 2, Math.PI * 2),
      rotZ: clampNumber(frame.root?.rotZ, 0, -2, 2),
      scale: clampNumber(frame.root?.scale, 1, 0.25, 2)
    },
    pose: normalizePose(frame.pose),
    poseMask: normalizePoseMask(frame.poseMask, frame.pose),
    tuning: tuning(frame.tuning)
  };
}

export function sampleMotion(motion, time) {
  const normalized = normalizeMotion(motion);
  const duration = normalized.duration;
  const localTime = normalized.loop ? modulo(time, duration) : Math.min(time, duration);
  const frames = normalized.frames;
  const first = frames[0];
  const last = frames[frames.length - 1];
  if (localTime <= first.time) return { frame: first, phase: 0 };
  if (localTime >= last.time) return { frame: last, phase: 1 };
  for (let i = 0; i < frames.length - 1; i += 1) {
    const a = frames[i];
    const b = frames[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = Math.max(0.001, b.time - a.time);
      const rawAlpha = (localTime - a.time) / span;
      const alpha = interpolateAlpha(rawAlpha, a.interpolation);
      return {
        frame: {
          time: localTime,
          profile: alpha < 0.5 ? a.profile : b.profile,
          root: lerpObject(a.root, b.root, alpha),
          pose: lerpPose(a.pose, b.pose, alpha),
          poseMask: mergePoseMasks(a.poseMask, b.poseMask),
          tuning: lerpObject(a.tuning, b.tuning, alpha)
        },
        phase: duration ? localTime / duration : 0
      };
    }
  }
  return { frame: last, phase: 1 };
}

function normalizePose(pose = {}) {
  const normalized = clonePose(DEFAULT_BONE_POSE);
  for (const key of MOTION_POSE_KEYS) {
    normalized[key] = {
      x: clampNumber(pose?.[key]?.x, 0, -1.75, 1.75),
      y: clampNumber(pose?.[key]?.y, 0, -1.75, 1.75),
      z: clampNumber(pose?.[key]?.z, 0, -1.75, 1.75)
    };
  }
  return normalized;
}

function normalizePoseMask(mask, pose = {}) {
  const explicit = Array.isArray(mask)
    ? mask.map(String).filter((key) => MOTION_POSE_KEYS.includes(key))
    : [];
  const active = activePoseKeys(pose);
  return [...new Set([...explicit, ...active])];
}

function activePoseKeys(pose = {}) {
  return MOTION_POSE_KEYS.filter((key) => isPoseActive(pose?.[key]));
}

function isPoseActive(rotation = {}) {
  return (
    Math.abs(Number(rotation.x) || 0) > POSE_EPSILON ||
    Math.abs(Number(rotation.y) || 0) > POSE_EPSILON ||
    Math.abs(Number(rotation.z) || 0) > POSE_EPSILON
  );
}

function mergePoseMasks(a = [], b = []) {
  return [...new Set([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])].filter((key) => MOTION_POSE_KEYS.includes(key)))];
}

function frameGridTimes(duration, frameRate = 12, maxFrames = MOTION_FRAME_LIMIT) {
  const safeDuration = clampNumber(duration, 2.4, 0.25, 12);
  const safeFps = clampNumber(Math.round(Number(frameRate) || 12), 12, 4, 60);
  const safeMax = clampNumber(Math.round(Number(maxFrames) || MOTION_FRAME_LIMIT), MOTION_FRAME_LIMIT, 2, MOTION_FRAME_LIMIT);
  const frameCount = Math.max(1, Math.ceil(safeDuration * safeFps));
  const stride = Math.max(1, Math.ceil(frameCount / Math.max(1, safeMax - 1)));
  const times = [];
  for (let frame = 0; frame <= frameCount; frame += stride) {
    times.push(roundFrameTime(Math.min(safeDuration, frame / safeFps)));
  }
  const last = times[times.length - 1];
  if (Math.abs(last - safeDuration) > 0.001) times.push(roundFrameTime(safeDuration));
  const unique = [...new Set(times)].sort((a, b) => a - b);
  while (unique.length > safeMax) unique.splice(Math.max(1, unique.length - 2), 1);
  if (unique[0] !== 0) unique.unshift(0);
  unique[unique.length - 1] = roundFrameTime(safeDuration);
  return unique;
}

function preserveFrameEvents(sourceFrames = [], targetFrames = []) {
  sourceFrames.forEach((source) => {
    if (!hasFrameEvent(source)) return;
    const target = nearestFrameByTime(targetFrames, source.time);
    if (!target) return;
    target.event = mergeFrameEvent(target.event, source.event);
  });
}

function nearestFrameByTime(frames = [], time = 0) {
  let nearest = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  frames.forEach((frame) => {
    const distance = Math.abs((Number(frame.time) || 0) - (Number(time) || 0));
    if (distance < bestDistance) {
      bestDistance = distance;
      nearest = frame;
    }
  });
  return nearest;
}

function hasFrameEvent(frame = {}) {
  return Boolean(frame.event?.bubble || (frame.event?.effect && frame.event.effect !== 'none'));
}

function mergeFrameEvent(target = {}, source = {}) {
  return normalizeFrameEvent({
    effect: source.effect && source.effect !== 'none' ? source.effect : target.effect,
    bubble: source.bubble || target.bubble
  });
}

function roundFrameTime(value) {
  return Number((Number(value) || 0).toFixed(3));
}

function lerpPose(a = {}, b = {}, alpha) {
  const pose = {};
  for (const key of MOTION_POSE_KEYS) {
    pose[key] = lerpObject(a[key] || DEFAULT_BONE_POSE[key], b[key] || DEFAULT_BONE_POSE[key], alpha);
  }
  return pose;
}

function clonePose(pose) {
  return Object.fromEntries(Object.entries(pose).map(([key, value]) => [key, { ...value }]));
}

function lerpObject(a, b, alpha) {
  const out = {};
  for (const key of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) {
    out[key] = lerp(Number(a?.[key]) || 0, Number(b?.[key]) || 0, alpha);
  }
  return out;
}

function lerp(a, b, alpha) {
  return a + (b - a) * alpha;
}

function smooth(t) {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

function interpolateAlpha(t, mode = 'smooth') {
  const x = Math.max(0, Math.min(1, t));
  if (mode === 'linear') return x;
  if (mode === 'ease-in') return x * x;
  if (mode === 'ease-out') return 1 - (1 - x) * (1 - x);
  if (mode === 'hold') return x >= 0.999 ? 1 : 0;
  if (mode === 'snap') return x < 0.5 ? 0 : 1;
  return smooth(x);
}

function normalizeInterpolation(mode) {
  return MOTION_INTERPOLATION_MODES.includes(mode) ? mode : 'smooth';
}

function normalizeTransition(transition = {}) {
  return {
    fadeIn: clampNumber(transition.fadeIn, DEFAULT_MOTION_TRANSITION.fadeIn, 0, 2),
    fadeOut: clampNumber(transition.fadeOut, DEFAULT_MOTION_TRANSITION.fadeOut, 0, 2)
  };
}

function normalizeFrameEvent(event = {}) {
  return {
    effect: MOTION_EVENT_EFFECTS.includes(event?.effect) ? event.effect : 'none',
    bubble: cleanText(event?.bubble, 96)
  };
}

function tuning(patch = {}) {
  return normalizeRigTuning(DEFAULT_RIG_TUNING, patch);
}

function cleanText(value, max = 96) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function modulo(value, duration) {
  return ((value % duration) + duration) % duration;
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function nextFrameTime(motion, sourceTime) {
  const duration = clampNumber(motion.duration, 2.4, 0.25, 12);
  const occupied = new Set((motion.frames || []).map((frame) => frame.time.toFixed(2)));
  for (let step = 0.1; step <= duration; step += 0.1) {
    const forward = Math.min(duration, sourceTime + step);
    if (!occupied.has(forward.toFixed(2))) return forward;
    const backward = Math.max(0, sourceTime - step);
    if (!occupied.has(backward.toFixed(2))) return backward;
  }
  return sourceTime;
}

function findFrameIndex(frames, frame) {
  const index = frames.findIndex(
    (candidate) =>
      Math.abs(candidate.time - frame.time) < 0.001 &&
      Math.abs((candidate.root?.x || 0) - (frame.root?.x || 0)) < 0.001 &&
      Math.abs((candidate.root?.y || 0) - (frame.root?.y || 0)) < 0.001
  );
  return index >= 0 ? index : Math.max(0, frames.length - 1);
}

function motionSignature(motion) {
  return JSON.stringify(normalizeMotion(motion));
}

function cleanId(value) {
  return String(value || 'motion').replace(/[^a-z0-9_-]/gi, '-').slice(0, 64) || 'motion';
}

function canUseStorage() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function loadMotionLibrary() {
  if (!canUseStorage()) return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(LIBRARY_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((motion) => ({ ...normalizeMotion(motion), savedAt: Number(motion.savedAt) || 0 }))
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, 12);
  } catch {
    return [];
  }
}

function saveMotionLibrary(library) {
  if (!canUseStorage()) return;
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(library.map((motion) => ({ ...normalizeMotion(motion), savedAt: motion.savedAt }))));
}
