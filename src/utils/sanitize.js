import { PERFORMANCE_BUDGET } from '../config/constants.js';

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g;

export function sanitizeText(value, max = PERFORMANCE_BUDGET.chatMaxLength) {
  return String(value ?? '')
    .replace(CONTROL_CHARS, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = String(value ?? '');
  return div.innerHTML;
}

export function safeJsonParse(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export function byteLength(value) {
  return new TextEncoder().encode(String(value ?? '')).byteLength;
}
