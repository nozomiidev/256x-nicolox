import { sanitizeText } from '../utils/sanitize.js';
import { createId } from '../utils/id.js';

export class ChatManager {
  constructor({ store, bus, network, avatars }) {
    this.store = store;
    this.bus = bus;
    this.network = network;
    this.avatars = avatars;
    this.bus.on('network:message', (message) => this.receive(message));
  }

  send(text) {
    const clean = sanitizeText(text);
    if (!clean) return;
    const local = this.store.get().localPlayer;
    const entry = {
      id: createId('chat'),
      playerId: local.id,
      name: local.name,
      text: clean,
      at: Date.now(),
      local: true
    };
    this.add(entry);
    this.avatars.showBubble(local.id, clean);
    this.network.send('chat', { id: entry.id, name: local.name, text: clean });
  }

  receive(message) {
    if (message.type !== 'chat') return;
    const entry = {
      id: message.payload.id || createId('chat'),
      playerId: message.from,
      name: message.payload.name || 'Peer',
      text: message.payload.text,
      at: message.t,
      local: false
    };
    this.add(entry);
    this.avatars.showBubble(message.from, entry.text);
  }

  system(text, tone = 'system') {
    this.add({
      id: createId('system'),
      playerId: 'system',
      name: tone,
      text: sanitizeText(text, 180),
      at: Date.now(),
      local: false,
      system: true
    });
  }

  add(entry) {
    this.store.set((state) => ({
      ...state,
      chat: [...state.chat.slice(-80), entry]
    }));
  }
}
