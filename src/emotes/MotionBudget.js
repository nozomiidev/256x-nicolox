import { PERFORMANCE_BUDGET } from '../config/constants.js';
import { byteLength } from '../utils/sanitize.js';
import { MOTION_POSE_KEYS, normalizeMotion } from './MotionStudio.js';

const ACTIVE_EPSILON = 0.001;

export function analyzeMotionBudget(motion) {
  const normalized = normalizeMotion(motion);
  const motionJson = JSON.stringify(normalized);
  const emoteMessage = {
    type: 'emote',
    from: 'local-preview',
    t: 0,
    payload: {
      id: 'motion',
      duration: normalized.duration,
      motion: normalized
    }
  };
  const actionMessage = {
    type: 'action',
    from: 'local-preview',
    t: 0,
    payload: {
      version: 1,
      id: 'budget-preview',
      name: normalized.name,
      emoteId: 'motion',
      duration: normalized.duration,
      motion: normalized,
      effect: 'motion',
      heldItemId: 'none',
      bubble: ''
    }
  };
  const frameCount = normalized.frames.length;
  const totalPoseChannels = frameCount * MOTION_POSE_KEYS.length * 3;
  const activePoseChannels = normalized.frames.reduce((total, frame) => total + countActivePoseChannels(frame.pose, frame.poseMask), 0);
  const keyedBones = new Set();
  const interpolationModes = new Set();
  const eventEffects = new Set();
  let eventCount = 0;
  normalized.frames.forEach((frame) => {
    interpolationModes.add(frame.interpolation || 'smooth');
    if (frame.event?.effect !== 'none' || frame.event?.bubble) {
      eventCount += 1;
      eventEffects.add(frame.event.effect || 'none');
    }
    for (const key of MOTION_POSE_KEYS) {
      const rotation = frame.pose?.[key];
      if (frame.poseMask?.includes(key) || (rotation && (isActive(rotation.x) || isActive(rotation.y) || isActive(rotation.z)))) keyedBones.add(key);
    }
  });
  const motionBytes = byteLength(motionJson);
  const emoteBytes = byteLength(JSON.stringify(emoteMessage));
  const actionBytes = byteLength(JSON.stringify(actionMessage));
  const networkLimit = PERFORMANCE_BUDGET.networkMessageMaxBytes;
  const frameDensity = Number((frameCount / Math.max(0.25, normalized.duration)).toFixed(2));
  const usage = Math.max(emoteBytes, actionBytes) / networkLimit;
  const warnings = [];
  if (usage > 0.9) warnings.push('Near DataChannel message budget.');
  if (frameCount >= 16) warnings.push('Frame cap reached.');
  if (frameDensity > 8) warnings.push('Dense keyframes; consider simplifying.');
  if (activePoseChannels === 0) warnings.push('No active bone channels.');
  return {
    duration: normalized.duration,
    transition: { ...normalized.transition },
    frameCount,
    frameLimit: 16,
    frameDensity,
    poseKeyCount: MOTION_POSE_KEYS.length,
    totalPoseChannels,
    activePoseChannels,
    activePoseRatio: totalPoseChannels ? activePoseChannels / totalPoseChannels : 0,
    keyedBones: [...keyedBones],
    interpolationModes: [...interpolationModes],
    eventCount,
    eventEffects: [...eventEffects],
    motionBytes,
    emoteBytes,
    actionBytes,
    networkLimit,
    networkUsage: usage,
    warnings
  };
}

function countActivePoseChannels(pose = {}, poseMask = []) {
  let count = 0;
  for (const key of MOTION_POSE_KEYS) {
    if (poseMask?.includes(key)) {
      count += 3;
      continue;
    }
    const rotation = pose?.[key] || {};
    if (isActive(rotation.x)) count += 1;
    if (isActive(rotation.y)) count += 1;
    if (isActive(rotation.z)) count += 1;
  }
  return count;
}

function isActive(value) {
  return Math.abs(Number(value) || 0) > ACTIVE_EPSILON;
}
