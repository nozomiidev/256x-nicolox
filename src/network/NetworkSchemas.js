import { byteLength, sanitizeText } from '../utils/sanitize.js';
import { PERFORMANCE_BUDGET } from '../config/constants.js';

const TYPES = new Set([
  'hello',
  'join',
  'leave',
  'state',
  'transform',
  'chat',
  'bubble',
  'emote',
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
      speed: finiteNumber(payload.speed, 0)
    };
  }
  if (type === 'emote') {
    return {
      id: sanitizeText(payload.id, 24),
      duration: finiteNumber(payload.duration, 1.2)
    };
  }
  if (type === 'interaction' || type === 'gameEvent') {
    return {
      id: sanitizeText(payload.id, 64),
      action: sanitizeText(payload.action, 64),
      value: payload.value
    };
  }
  return payload;
}

function cleanVector(value) {
  if (!Array.isArray(value)) return [0, 0, 0];
  return [0, 1, 2].map((index) => finiteNumber(value[index], 0));
}

function finiteNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}
