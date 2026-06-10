export function createId(prefix = 'id') {
  const id =
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${id}`;
}

export function shortId(id) {
  return String(id).split('-').at(-1)?.slice(0, 6) || 'local';
}
