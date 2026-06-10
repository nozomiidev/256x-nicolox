export function createIntervalGate(hz) {
  const interval = 1000 / hz;
  let last = 0;
  return (now = performance.now()) => {
    if (now - last < interval) return false;
    last = now;
    return true;
  };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
