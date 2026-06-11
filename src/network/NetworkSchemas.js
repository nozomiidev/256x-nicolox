import { byteLength, sanitizeText } from '../utils/sanitize.js';
import { PERFORMANCE_BUDGET } from '../config/constants.js';
import { DEFAULT_MOTION_TRANSITION, MOTION_EVENT_EFFECTS, MOTION_INTERPOLATION_MODES, MOTION_POSE_KEYS } from '../emotes/MotionStudio.js';
import { normalizeActionMacro } from '../game/ActionMacroStudio.js';

const TYPES = new Set([
  'hello',
  'join',
  'leave',
  'state',
  'transform',
  'chat',
  'bubble',
  'emote',
  'action',
  'interaction',
  'gameEvent',
  'ping',
  'pong'
]);

export function createMessage(type, from, payload = {}) {
  return {
    type,
    from,
    t: Date.now(),
    payload
  };
}

export function validateNetworkMessage(message) {
  if (!message || typeof message !== 'object') return null;
  if (!TYPES.has(message.type)) return null;
  if (byteLength(JSON.stringify(message)) > PERFORMANCE_BUDGET.networkMessageMaxBytes) return null;
  const from = sanitizeText(message.from, 96);
  if (!from) return null;
  return {
    type: message.type,
    from,
    t: Number(message.t) || Date.now(),
    payload: cleanPayload(message.type, message.payload)
  };
}

function cleanPayload(type, payload = {}) {
  if (!payload || typeof payload !== 'object') return {};
  if (type === 'chat' || type === 'bubble') {
    return {
      id: sanitizeText(payload.id, 96),
      name: sanitizeText(payload.name, 32),
      text: sanitizeText(payload.text)
    };
  }
  if (type === 'hello' || type === 'join' || type === 'state') {
    return {
      id: sanitizeText(payload.id, 96),
      name: sanitizeText(payload.name, 32),
      avatarId: sanitizeText(payload.avatarId, 96),
      heldItemId: sanitizeText(payload.heldItemId, 32) || 'none',
      position: cleanVector(payload.position),
      rotationY: finiteNumber(payload.rotationY, 0),
      score: finiteNumber(payload.score, 0)
    };
  }
  if (type === 'transform') {
    return {
      position: cleanVector(payload.position),
      rotationY: finiteNumber(payload.rotationY, 0),
      grounded: Boolean(payload.grounded),
      moving: Boolean(payload.moving),
      speed: finiteNumber(payload.speed, 0),
      forward: clampNumber(payload.forward, 0, -1, 1),
      strafe: clampNumber(payload.strafe, 0, -1, 1),
      turn: clampNumber(payload.turn, 0, -1, 1)
    };
  }
  if (type === 'emote') {
    return {
      id: sanitizeText(payload.id, 24),
      duration: finiteNumber(payload.duration, 1.2),
      motion: cleanMotion(payload.motion)
    };
  }
  if (type === 'action') {
    return normalizeActionMacro({
      ...payload,
      motion: cleanMotion(payload.motion)
    });
  }
  if (type === 'interaction' || type === 'gameEvent') {
    return {
      id: sanitizeText(payload.id, 64),
      action: sanitizeText(payload.action, 64),
      value: payload.value
    };
  }
  if (type === 'ping' || type === 'pong') {
    return {
      sentAt: finiteNumber(payload.sentAt, Date.now())
    };
  }
  return payload;
}

function cleanMotion(motion) {
  if (!motion || typeof motion !== 'object') return null;
  const duration = clampNumber(motion.duration, 1.2, 0.25, 12);
  const frames = Array.isArray(motion.frames) ? motion.frames.slice(0, 16) : [];
  return {
    version: 1,
    id: sanitizeText(motion.id, 64) || 'peer-motion',
    name: sanitizeText(motion.name, 48) || 'Peer motion',
    duration,
    loop: Boolean(motion.loop),
    transition: cleanMotionTransition(motion.transition, duration),
    frames: frames.map((frame) => ({
      time: clampNumber(frame?.time, 0, 0, duration),
      profile: ['rest', 'a-pose', 'relaxed'].includes(frame?.profile) ? frame.profile : 'relaxed',
      interpolation: MOTION_INTERPOLATION_MODES.includes(frame?.interpolation) ? frame.interpolation : 'smooth',
      event: cleanMotionEvent(frame?.event),
      root: {
        x: clampNumber(frame?.root?.x, 0, -2, 2),
        y: clampNumber(frame?.root?.y, 0, -1, 2),
        z: clampNumber(frame?.root?.z, 0, -2, 2),
        rotX: clampNumber(frame?.root?.rotX, 0, -2, 2),
        rotY: clampNumber(frame?.root?.rotY, 0, -Math.PI * 2, Math.PI * 2),
        rotZ: clampNumber(frame?.root?.rotZ, 0, -2, 2),
        scale: clampNumber(frame?.root?.scale, 1, 0.25, 2)
      },
      pose: cleanPose(frame?.pose),
      poseMask: cleanPoseMask(frame?.poseMask, frame?.pose),
      tuning: {
        armDrop: clampNumber(frame?.tuning?.armDrop, 1, -2, 2),
        armX: clampNumber(frame?.tuning?.armX, 0.15, -2, 2),
        armY: clampNumber(frame?.tuning?.armY, 0.95, -2, 2),
        armZ: clampNumber(frame?.tuning?.armZ, 0.45, -2, 2),
        walkSwing: clampNumber(frame?.tuning?.walkSwing, 1, 0, 2),
        walkStride: clampNumber(frame?.tuning?.walkStride, 1, 0, 2),
        kneeLift: clampNumber(frame?.tuning?.kneeLift, 1, 0, 2),
        footRoll: clampNumber(frame?.tuning?.footRoll, 1, 0, 2),
        hipBounce: clampNumber(frame?.tuning?.hipBounce, 1, 0, 2),
        bodyLean: clampNumber(frame?.tuning?.bodyLean, 1, 0, 2),
        idle: clampNumber(frame?.tuning?.idle, 1, 0, 2)
      }
    }))
  };
}

function cleanMotionTransition(transition = {}, duration = 1.2) {
  return {
    fadeIn: clampNumber(transition?.fadeIn, DEFAULT_MOTION_TRANSITION.fadeIn, 0, Math.min(2, duration)),
    fadeOut: clampNumber(transition?.fadeOut, DEFAULT_MOTION_TRANSITION.fadeOut, 0, Math.min(2, duration))
  };
}

function cleanPose(pose = {}) {
  return Object.fromEntries(
    MOTION_POSE_KEYS.map((key) => [
      key,
      {
        x: clampNumber(pose?.[key]?.x, 0, -1.75, 1.75),
        y: clampNumber(pose?.[key]?.y, 0, -1.75, 1.75),
        z: clampNumber(pose?.[key]?.z, 0, -1.75, 1.75)
      }
    ])
  );
}

function cleanPoseMask(mask = [], pose = {}) {
  const explicit = Array.isArray(mask) ? mask.map(String).filter((key) => MOTION_POSE_KEYS.includes(key)) : [];
  const active = MOTION_POSE_KEYS.filter((key) => {
    const rotation = pose?.[key] || {};
    return Math.abs(Number(rotation.x) || 0) > 0.001 || Math.abs(Number(rotation.y) || 0) > 0.001 || Math.abs(Number(rotation.z) || 0) > 0.001;
  });
  return [...new Set([...explicit, ...active])];
}

function cleanMotionEvent(event = {}) {
  return {
    effect: MOTION_EVENT_EFFECTS.includes(event?.effect) ? event.effect : 'none',
    bubble: sanitizeText(event?.bubble || '', 96)
  };
}

function cleanVector(value) {
  if (!Array.isArray(value)) return [0, 0, 0];
  return [0, 1, 2].map((index) => finiteNumber(value[index], 0));
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clampNumber(value, fallback, min, max) {
  const number = finiteNumber(value, fallback);
  return Math.max(min, Math.min(max, number));
}
