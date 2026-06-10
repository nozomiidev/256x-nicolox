export class StateStore {
  constructor(initialState = {}) {
    this.state = {
      status: 'booting',
      localPlayer: null,
      peers: new Map(),
      chat: [],
      score: 0,
      network: {
        role: 'offline',
        state: 'idle',
        localSignal: '',
        remoteSignal: '',
        error: '',
        latencyMs: null
      },
      assets: {
        avatars: [],
        emotes: [],
        worlds: [],
        selectedWorldId: 'nicolox-plaza',
        loading: [],
        errors: []
      },
      debug: {
        fps: 0,
        triangles: 0,
        drawCalls: 0,
        quality: 'balanced',
        peers: 0
      },
      settings: {
        renderQuality: 'balanced',
        motionPathPreview: false,
        motionOnionSkin: false
      },
      ...initialState
    };
    this.listeners = new Set();
  }

  get() {
    return this.state;
  }

  set(patchOrUpdater) {
    const next =
      typeof patchOrUpdater === 'function'
        ? patchOrUpdater(this.state)
        : { ...this.state, ...patchOrUpdater };
    this.state = next;
    for (const listener of [...this.listeners]) listener(this.state);
  }

  subscribe(listener) {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }
}
