import { NETWORK_CONFIG } from '../config/constants.js';
import { createId } from '../utils/id.js';
import { safeJsonParse } from '../utils/sanitize.js';
import { createMessage, validateNetworkMessage } from './NetworkSchemas.js';

export class WebRTCSignalingAdapter {
  constructor({ bus, store }) {
    this.bus = bus;
    this.store = store;
    this.connections = new Map();
    this.pendingHost = null;
  }

  async createHostOffer() {
    this.closePending();
    const connection = this.createConnection('host');
    const channel = connection.pc.createDataChannel('256x-room', {
      ordered: false,
      maxRetransmits: 2
    });
    this.attachChannel(connection, channel);
    connection.pc.onicecandidate = () => {};
    const offer = await connection.pc.createOffer();
    await connection.pc.setLocalDescription(offer);
    await this.waitForIce(connection.pc);
    this.pendingHost = connection;
    this.setNetwork({ role: 'host', state: 'offer-ready', localSignal: this.packSignal(connection.pc.localDescription) });
    return connection.pc.localDescription;
  }

  async acceptHostAnswer(answerText) {
    const signal = this.unpackSignal(answerText);
    if (!this.pendingHost) throw new Error('Create a host offer before applying an answer.');
    await this.pendingHost.pc.setRemoteDescription(signal);
    this.setNetwork({ role: 'host', state: 'connecting', remoteSignal: answerText, error: '' });
  }

  async createGuestAnswer(offerText) {
    const offer = this.unpackSignal(offerText);
    const connection = this.createConnection('guest');
    connection.pc.ondatachannel = (event) => this.attachChannel(connection, event.channel);
    await connection.pc.setRemoteDescription(offer);
    const answer = await connection.pc.createAnswer();
    await connection.pc.setLocalDescription(answer);
    await this.waitForIce(connection.pc);
    this.setNetwork({
      role: 'guest',
      state: 'answer-ready',
      remoteSignal: offerText,
      localSignal: this.packSignal(connection.pc.localDescription),
      error: ''
    });
    return connection.pc.localDescription;
  }

  broadcast(type, payload = {}) {
    const local = this.store.get().localPlayer;
    if (!local) return;
    const message = createMessage(type, local.id, payload);
    const json = JSON.stringify(message);
    for (const connection of this.connections.values()) {
      if (connection.channel?.readyState === 'open') {
        connection.channel.send(json);
      }
    }
  }

  closeAll() {
    for (const connection of this.connections.values()) {
      connection.channel?.close();
      connection.pc.close();
    }
    this.connections.clear();
    this.pendingHost = null;
    this.setNetwork({ role: 'offline', state: 'idle', localSignal: '', remoteSignal: '', error: '' });
  }

  closePending() {
    if (this.pendingHost) {
      this.pendingHost.channel?.close();
      this.pendingHost.pc.close();
      this.connections.delete(this.pendingHost.id);
      this.pendingHost = null;
    }
  }

  createConnection(role) {
    const id = createId('rtc');
    const pc = new RTCPeerConnection({ iceServers: NETWORK_CONFIG.iceServers });
    const connection = { id, role, pc, channel: null, peerId: null };
    pc.onconnectionstatechange = () => {
      this.setNetwork({ state: pc.connectionState });
      if (['failed', 'disconnected', 'closed'].includes(pc.connectionState)) {
        if (connection.peerId) this.bus.emit('network:peer-left', { peerId: connection.peerId });
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        this.setNetwork({ error: 'ICE failed. A TURN server may be required on this network.' });
      }
    };
    this.connections.set(id, connection);
    return connection;
  }

  attachChannel(connection, channel) {
    connection.channel = channel;
    channel.onopen = () => {
      this.setNetwork({ state: 'connected', error: '' });
      const local = this.store.get().localPlayer;
      if (local) {
        this.broadcast('hello', {
          id: local.id,
          name: local.name,
          avatarId: local.avatarId,
          heldItemId: local.heldItemId || 'none',
          position: local.position,
          rotationY: local.rotationY,
          score: this.store.get().score
        });
      }
    };
    channel.onmessage = (event) => {
      const parsed = safeJsonParse(event.data);
      const message = validateNetworkMessage(parsed);
      if (!message) return;
      if (message.type === 'hello' || message.type === 'join') {
        connection.peerId = message.payload.id || message.from;
      }
      this.bus.emit('network:message', message);
    };
    channel.onclose = () => {
      this.setNetwork({ state: 'closed' });
      if (connection.peerId) this.bus.emit('network:peer-left', { peerId: connection.peerId });
    };
  }

  packSignal(description) {
    return JSON.stringify(description, null, 2);
  }

  unpackSignal(text) {
    const parsed = safeJsonParse(text);
    if (!parsed?.type || !parsed?.sdp) throw new Error('Invalid WebRTC signal JSON.');
    return parsed;
  }

  waitForIce(pc) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const onState = () => {
        if (pc.iceGatheringState === 'complete') done();
      };
      const done = () => {
        clearTimeout(timeout);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      };
      const timeout = setTimeout(done, NETWORK_CONFIG.iceGatherTimeoutMs);
      pc.addEventListener('icegatheringstatechange', onState);
    });
  }

  setNetwork(patch) {
    this.store.set((state) => ({
      ...state,
      network: { ...state.network, ...patch }
    }));
  }
}
