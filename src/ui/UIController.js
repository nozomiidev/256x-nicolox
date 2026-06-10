import QRCode from 'qrcode';
import { APP_VERSION } from '../config/constants.js';
import { EMOTE_LABELS } from '../emotes/emoteDefinitions.js';
import { sanitizeText } from '../utils/sanitize.js';

export class UIController {
  constructor({ root, store, bus, registry, app }) {
    this.root = root;
    this.store = store;
    this.bus = bus;
    this.registry = registry;
    this.app = app;
    this.lastAvatarIds = '';
    this.lastChatIds = '';
    this.toastTimer = null;
    this.unsubscribe = null;
    this.bus.on('ui:toast', (toast) => this.toast(toast.message, toast.tone));
  }

  async init() {
    this.root.innerHTML = this.template();
    this.nodes = {
      name: this.root.querySelector('#player-name'),
      avatarList: this.root.querySelector('#avatar-list'),
      playerList: this.root.querySelector('#player-list'),
      chatLog: this.root.querySelector('#chat-log'),
      chatInput: this.root.querySelector('#chat-input'),
      localSignal: this.root.querySelector('#local-signal'),
      remoteSignal: this.root.querySelector('#remote-signal'),
      networkState: this.root.querySelector('#network-state'),
      signalHint: this.root.querySelector('#signal-hint'),
      qr: this.root.querySelector('#signal-qr'),
      qrWrap: this.root.querySelector('#qr-wrap'),
      score: this.root.querySelector('#score-value'),
      debug: this.root.querySelector('#debug-values'),
      rigSummary: this.root.querySelector('#rig-summary'),
      rigProfile: this.root.querySelector('#rig-profile'),
      showSkeleton: this.root.querySelector('#show-skeleton'),
      armDrop: this.root.querySelector('#rig-arm-drop'),
      armX: this.root.querySelector('#rig-arm-x'),
      armY: this.root.querySelector('#rig-arm-y'),
      armZ: this.root.querySelector('#rig-arm-z'),
      walkSwing: this.root.querySelector('#rig-walk-swing'),
      idleAmount: this.root.querySelector('#rig-idle'),
      loading: this.root.querySelector('#loading-line'),
      errors: this.root.querySelector('#error-line'),
      toast: this.root.querySelector('#toast'),
      mobileStick: this.root.querySelector('#move-stick'),
      mobileKnob: this.root.querySelector('#move-knob')
    };
    this.bind();
    this.unsubscribe = this.store.subscribe((state) => this.render(state));
  }

  template() {
    return `
      <section class="hud hud-left" aria-label="Session controls">
        <header class="brand-row">
          <div>
            <h1>256x Nicolox</h1>
            <p>Static P2P 3D plaza</p>
          </div>
          <span class="version">v${APP_VERSION}</span>
        </header>

        <label class="field">
          <span>Name</span>
          <input id="player-name" maxlength="32" autocomplete="nickname" />
        </label>

        <div class="section-head">
          <strong>Avatars</strong>
          <span id="loading-line"></span>
        </div>
        <div id="avatar-list" class="avatar-list"></div>
        <label id="drop-zone" class="drop-zone">
          <input id="avatar-file" type="file" accept=".glb,.gltf,.vrm,.fbx" />
          <span>Drop GLB / glTF / VRM / FBX</span>
        </label>
        <p id="error-line" class="inline-error"></p>
      </section>

      <section class="hud hud-right" aria-label="Network and chat">
        <div class="tabs">
          <button class="tab is-active" data-tab="room">Room</button>
          <button class="tab" data-tab="chat">Chat</button>
          <button class="tab" data-tab="rig">Rig</button>
          <button class="tab" data-tab="debug">Debug</button>
        </div>

        <div class="tab-panel is-active" data-panel="room">
          <div class="status-row">
            <span id="network-state" class="status-pill">offline</span>
            <span>Score <strong id="score-value">0</strong></span>
          </div>
          <div class="signal-actions">
            <button id="host-offer">Host offer</button>
            <button id="guest-answer">Guest answer</button>
            <button id="apply-answer">Apply answer</button>
            <button id="disconnect">Disconnect</button>
          </div>
          <label class="field signal-field">
            <span>Local signal</span>
            <textarea id="local-signal" readonly spellcheck="false"></textarea>
          </label>
          <div class="signal-copy-row">
            <button id="copy-signal">Copy signal</button>
            <button id="clear-signal">Clear text</button>
            <span id="signal-hint"></span>
          </div>
          <label class="field signal-field">
            <span>Remote signal</span>
            <textarea id="remote-signal" spellcheck="false"></textarea>
          </label>
          <div id="qr-wrap" class="qr-wrap" hidden>
            <canvas id="signal-qr" width="144" height="144"></canvas>
            <span>Signal QR</span>
          </div>
          <div class="section-head">
            <strong>Players</strong>
          </div>
          <div id="player-list" class="player-list"></div>
          <button id="reset-world" class="wide-button">Reset coins</button>
        </div>

        <div class="tab-panel" data-panel="chat">
          <div id="chat-log" class="chat-log"></div>
          <form id="chat-form" class="chat-form">
            <input id="chat-input" maxlength="160" autocomplete="off" placeholder="Message" />
            <button type="submit">Send</button>
          </form>
        </div>

        <div class="tab-panel" data-panel="rig">
          <label class="field">
            <span>Pose profile</span>
            <select id="rig-profile">
              <option value="relaxed">Relaxed</option>
              <option value="a-pose">A-pose</option>
              <option value="rest">Original rest</option>
            </select>
          </label>
          <label class="toggle-row">
            <input id="show-skeleton" type="checkbox" />
            <span>Show skeleton</span>
          </label>
          <div class="rig-sliders">
            <label>
              <span>Arm scale</span>
              <input id="rig-arm-drop" type="range" min="-2" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Arm X</span>
              <input id="rig-arm-x" type="range" min="-2" max="2" step="0.05" value="0.15" />
            </label>
            <label>
              <span>Arm Y</span>
              <input id="rig-arm-y" type="range" min="-2" max="2" step="0.05" value="0.95" />
            </label>
            <label>
              <span>Arm Z</span>
              <input id="rig-arm-z" type="range" min="-2" max="2" step="0.05" value="0.45" />
            </label>
            <label>
              <span>Walk swing</span>
              <input id="rig-walk-swing" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Idle motion</span>
              <input id="rig-idle" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
          </div>
          <div id="rig-summary" class="rig-summary"></div>
        </div>

        <div class="tab-panel" data-panel="debug">
          <div id="debug-values" class="debug-grid"></div>
          <div class="debug-note">
            WebRTC uses manual signaling only. Runtime messages are validated and sent over DataChannel.
          </div>
        </div>
      </section>

      <nav class="emote-bar" aria-label="Emotes">
        ${Object.entries(EMOTE_LABELS)
          .map(([id, label], index) => `<button data-emote="${id}" title="${label}">${index + 1}. ${label}</button>`)
          .join('')}
      </nav>

      <div class="touch-controls" aria-label="Mobile controls">
        <div id="move-stick" class="move-stick"><span id="move-knob"></span></div>
        <button id="touch-jump" class="touch-jump">Jump</button>
      </div>

      <div id="toast" class="toast" hidden></div>
    `;
  }

  bind() {
    this.nodes.name.addEventListener('change', () => this.app.setName(this.nodes.name.value));
    this.root.querySelector('#chat-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const text = this.nodes.chatInput.value;
      this.nodes.chatInput.value = '';
      this.app.sendChat(text);
    });
    this.root.querySelector('#host-offer').addEventListener('click', () => this.runSignal(() => this.app.createHostOffer()));
    this.root.querySelector('#guest-answer').addEventListener('click', () =>
      this.runSignal(() => this.app.createGuestAnswer(this.nodes.remoteSignal.value))
    );
    this.root.querySelector('#apply-answer').addEventListener('click', () =>
      this.runSignal(() => this.app.acceptAnswer(this.nodes.remoteSignal.value))
    );
    this.root.querySelector('#disconnect').addEventListener('click', () => this.app.disconnect());
    this.root.querySelector('#reset-world').addEventListener('click', () => this.app.resetWorld());
    this.nodes.rigProfile.addEventListener('change', () => {
      this.app.setRigProfile(this.nodes.rigProfile.value);
      this.renderRig();
    });
    this.nodes.showSkeleton.addEventListener('change', () => {
      this.app.toggleSkeleton(this.nodes.showSkeleton.checked);
    });
    [this.nodes.armDrop, this.nodes.armX, this.nodes.armY, this.nodes.armZ, this.nodes.walkSwing, this.nodes.idleAmount].forEach((input) => {
      input.addEventListener('input', () => this.applyRigTuning());
    });
    this.root.querySelector('#copy-signal').addEventListener('click', () => this.copySignal());
    this.root.querySelector('#clear-signal').addEventListener('click', () => {
      this.nodes.remoteSignal.value = '';
      this.nodes.localSignal.value = '';
      this.nodes.qrWrap.hidden = true;
    });
    this.root.querySelector('#avatar-file').addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) this.runAction(() => this.app.importAvatarFile(file));
      event.target.value = '';
    });
    this.root.querySelector('#drop-zone').addEventListener('dragover', (event) => {
      event.preventDefault();
      event.currentTarget.classList.add('is-dragging');
    });
    this.root.querySelector('#drop-zone').addEventListener('dragleave', (event) => {
      event.currentTarget.classList.remove('is-dragging');
    });
    this.root.querySelector('#drop-zone').addEventListener('drop', (event) => {
      event.preventDefault();
      event.currentTarget.classList.remove('is-dragging');
      const file = event.dataTransfer?.files?.[0];
      if (file) this.runAction(() => this.app.importAvatarFile(file));
    });
    this.root.querySelectorAll('[data-emote]').forEach((button) => {
      button.addEventListener('click', () => this.app.playEmote(button.dataset.emote));
    });
    this.root.querySelectorAll('[data-tab]').forEach((button) => {
      button.addEventListener('click', () => this.selectTab(button.dataset.tab));
    });
    this.bindTouchStick();
  }

  bindTouchStick() {
    let active = false;
    const reset = () => {
      active = false;
      this.nodes.mobileKnob.style.transform = 'translate(-50%, -50%)';
      this.app.setTouchMove(0, 0);
    };
    this.nodes.mobileStick.addEventListener('pointerdown', (event) => {
      active = true;
      this.nodes.mobileStick.setPointerCapture?.(event.pointerId);
      this.moveStick(event);
    });
    this.nodes.mobileStick.addEventListener('pointermove', (event) => {
      if (active) this.moveStick(event);
    });
    this.nodes.mobileStick.addEventListener('pointerup', reset);
    this.nodes.mobileStick.addEventListener('pointercancel', reset);
    this.root.querySelector('#touch-jump').addEventListener('click', () => this.app.queueJump());
  }

  moveStick(event) {
    const rect = this.nodes.mobileStick.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    const length = Math.min(1, Math.hypot(x, y));
    const angle = Math.atan2(y, x);
    const nx = Math.cos(angle) * length;
    const ny = Math.sin(angle) * length;
    this.nodes.mobileKnob.style.transform = `translate(calc(-50% + ${nx * 34}px), calc(-50% + ${ny * 34}px))`;
    this.app.setTouchMove(nx, -ny);
  }

  selectTab(tab) {
    this.root.querySelectorAll('[data-tab]').forEach((button) => button.classList.toggle('is-active', button.dataset.tab === tab));
    this.root
      .querySelectorAll('[data-panel]')
      .forEach((panel) => panel.classList.toggle('is-active', panel.dataset.panel === tab));
  }

  applyRigTuning() {
    this.app.setRigTuning({
      armDrop: Number(this.nodes.armDrop.value),
      armX: Number(this.nodes.armX.value),
      armY: Number(this.nodes.armY.value),
      armZ: Number(this.nodes.armZ.value),
      walkSwing: Number(this.nodes.walkSwing.value),
      idle: Number(this.nodes.idleAmount.value)
    });
    this.renderRig();
  }

  async runSignal(action) {
    await this.runAction(action);
    await this.updateQr(this.store.get().network.localSignal);
  }

  async runAction(action) {
    try {
      await action();
    } catch (error) {
      console.warn(error);
      this.toast(error.message || 'Action failed', 'bad');
    }
  }

  render(state) {
    if (document.activeElement !== this.nodes.name) this.nodes.name.value = state.localPlayer?.name || '';
    this.renderAvatars(state);
    this.renderAssetStatus(state);
    this.renderPlayers(state);
    this.renderChat(state);
    this.renderNetwork(state);
    this.renderRig();
    this.renderDebug(state);
  }

  renderAvatars(state) {
    const ids = state.assets.avatars.map((avatar) => avatar.id).join('|') + `:${state.localPlayer?.avatarId}`;
    if (ids === this.lastAvatarIds) return;
    this.lastAvatarIds = ids;
    this.nodes.avatarList.replaceChildren(
      ...state.assets.avatars.map((asset) => {
        const button = document.createElement('button');
        button.className = 'avatar-card';
        button.toggleAttribute('aria-current', asset.id === state.localPlayer?.avatarId);
        button.addEventListener('click', () => this.app.selectAvatar(asset.id));
        const image = document.createElement('span');
        image.className = 'avatar-thumb';
        if (asset.thumbnail) image.style.backgroundImage = `url("${this.registry.resolve(asset.thumbnail)}")`;
        const text = document.createElement('span');
        text.className = 'avatar-meta';
        const title = document.createElement('strong');
        title.textContent = asset.name;
        const sub = document.createElement('small');
        sub.textContent = `${asset.format?.toUpperCase() || 'ASSET'} / ${asset.polycount || '?'} tris`;
        text.append(title, sub);
        button.append(image, text);
        return button;
      })
    );
  }

  renderAssetStatus(state) {
    this.nodes.loading.textContent = state.assets.loading.length ? `Loading ${state.assets.loading.length}` : '';
    this.nodes.errors.textContent = state.assets.errors.slice(-1)[0] || '';
  }

  renderPlayers(state) {
    const local = state.localPlayer;
    const rows = [
      { id: local?.id, name: `${local?.name || 'Local'} (you)`, avatarId: local?.avatarId, local: true },
      ...[...state.peers.values()]
    ];
    this.nodes.playerList.replaceChildren(
      ...rows.map((peer) => {
        const row = document.createElement('div');
        row.className = 'player-row';
        const dot = document.createElement('span');
        dot.className = `dot ${peer.local ? 'is-local' : ''}`;
        const label = document.createElement('span');
        label.textContent = peer.local ? peer.name || 'Local' : `${peer.name || 'Peer'} #${String(peer.id || '').slice(-4)}`;
        const avatar = document.createElement('small');
        avatar.textContent = peer.avatarId || '';
        row.append(dot, label, avatar);
        return row;
      })
    );
  }

  renderChat(state) {
    const ids = state.chat.map((entry) => entry.id).join('|');
    if (ids === this.lastChatIds) return;
    this.lastChatIds = ids;
    this.nodes.chatLog.replaceChildren(
      ...state.chat.map((entry) => {
        const row = document.createElement('div');
        row.className = `chat-row ${entry.local ? 'is-local' : ''} ${entry.system ? 'is-system' : ''}`;
        const name = document.createElement('strong');
        name.textContent = entry.name;
        const text = document.createElement('span');
        text.textContent = entry.text;
        row.append(name, text);
        return row;
      })
    );
    this.nodes.chatLog.scrollTop = this.nodes.chatLog.scrollHeight;
  }

  renderNetwork(state) {
    const network = state.network;
    this.nodes.networkState.textContent = `${network.role} / ${network.state}`;
    this.nodes.networkState.dataset.state = network.state;
    if (document.activeElement !== this.nodes.localSignal) {
      this.nodes.localSignal.value = network.localSignal || '';
    }
    if (network.error) this.toast(network.error, 'bad');
    this.nodes.signalHint.textContent = network.localSignal ? `${network.localSignal.length} chars` : '';
    this.nodes.score.textContent = String(state.score);
  }

  renderDebug(state) {
    const debug = state.debug;
    const values = [
      ['FPS', debug.fps],
      ['Triangles', debug.triangles],
      ['Draw calls', debug.drawCalls],
      ['Peers', debug.peers],
      ['Assets', state.assets.avatars.length]
    ];
    this.nodes.debug.replaceChildren(
      ...values.map(([key, value]) => {
        const div = document.createElement('div');
        const k = document.createElement('span');
        k.textContent = key;
        const v = document.createElement('strong');
        v.textContent = String(value);
        div.append(k, v);
        return div;
      })
    );
  }

  renderRig() {
    const summary = this.app.getRigSummary?.();
    if (!summary || !this.nodes.rigSummary) return;
    if (this.nodes.rigProfile.value !== summary.profile) {
      this.nodes.rigProfile.value = summary.profile || 'relaxed';
    }
    if (document.activeElement !== this.nodes.armDrop) this.nodes.armDrop.value = summary.tuning?.armDrop ?? 1;
    if (document.activeElement !== this.nodes.armX) this.nodes.armX.value = summary.tuning?.armX ?? 0.15;
    if (document.activeElement !== this.nodes.armY) this.nodes.armY.value = summary.tuning?.armY ?? 0.95;
    if (document.activeElement !== this.nodes.armZ) this.nodes.armZ.value = summary.tuning?.armZ ?? 0.45;
    if (document.activeElement !== this.nodes.walkSwing) this.nodes.walkSwing.value = summary.tuning?.walkSwing ?? 1;
    if (document.activeElement !== this.nodes.idleAmount) this.nodes.idleAmount.value = summary.tuning?.idle ?? 1;
    const chips = [
      ['Type', summary.type],
      ['Bones', summary.boneCount],
      ['Skinned', summary.skinnedMeshCount],
      ['Meshes', summary.meshCount],
      ['Morphs', summary.morphTargetCount],
      ['Clips', summary.animationClips?.length || 0]
    ];
    const wrap = document.createElement('div');
    wrap.className = 'rig-summary-inner';
    const grid = document.createElement('div');
    grid.className = 'debug-grid';
    for (const [key, value] of chips) {
      const item = document.createElement('div');
      const label = document.createElement('span');
      label.textContent = key;
      const strong = document.createElement('strong');
      strong.textContent = String(value);
      item.append(label, strong);
      grid.append(item);
    }
    wrap.append(grid);

    const missing = document.createElement('p');
    missing.className = summary.missingCoreBones?.length ? 'rig-warning' : 'rig-ok';
    missing.textContent = summary.missingCoreBones?.length
      ? `Missing core bones: ${summary.missingCoreBones.join(', ')}`
      : 'Core humanoid bones detected.';
    wrap.append(missing);

    const clips = document.createElement('div');
    clips.className = 'rig-list';
    const clipTitle = document.createElement('strong');
    clipTitle.textContent = 'Clips';
    const clipText = document.createElement('span');
    clipText.textContent = summary.animationClips?.length
      ? summary.animationClips.map((clip) => `${clip.name} (${clip.duration}s)`).join(', ')
      : 'Procedural rig animation only';
    clips.append(clipTitle, clipText);
    wrap.append(clips);

    const bones = document.createElement('details');
    bones.className = 'rig-bones';
    const title = document.createElement('summary');
    title.textContent = 'Detected bones';
    const list = document.createElement('p');
    list.textContent = summary.boneNames?.join(', ') || 'No bones; pseudo-rig fallback active.';
    bones.append(title, list);
    wrap.append(bones);
    this.nodes.rigSummary.replaceChildren(wrap);
  }

  async copySignal() {
    const text = this.nodes.localSignal.value;
    if (!text) return;
    await navigator.clipboard?.writeText(text);
    this.toast('Signal copied', 'good');
  }

  async updateQr(text) {
    if (!text || text.length > 2200) {
      this.nodes.qrWrap.hidden = true;
      return;
    }
    try {
      await QRCode.toCanvas(this.nodes.qr, text, { margin: 1, width: 144 });
      this.nodes.qrWrap.hidden = false;
    } catch {
      this.nodes.qrWrap.hidden = true;
    }
  }

  toast(message, tone = 'neutral') {
    const clean = sanitizeText(message, 180);
    if (!clean) return;
    this.nodes.toast.textContent = clean;
    this.nodes.toast.dataset.tone = tone;
    this.nodes.toast.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.nodes.toast.hidden = true;
    }, 3200);
  }
}
