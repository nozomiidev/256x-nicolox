export class EventBus {
  constructor() {
    this.listeners = new Map();
  }

  on(type, handler) {
    const set = this.listeners.get(type) || new Set();
    set.add(handler);
    this.listeners.set(type, set);
    return () => set.delete(handler);
  }

  emit(type, payload) {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const handler of [...set]) {
      handler(payload);
    }
  }
}
