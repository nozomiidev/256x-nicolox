import QRCode from 'qrcode';
import { HELD_ITEMS } from '../avatars/AttachmentController.js';
import { MATERIAL_MODES } from '../avatars/MaterialController.js';
import { RIG_BONE_KEYS } from '../avatars/RigController.js';
import { APP_VERSION, RENDER_PROFILES } from '../config/constants.js';
import { BUILTIN_MOTION_IDS } from '../emotes/builtinMotions.js';
import { EMOTE_LABELS } from '../emotes/emoteDefinitions.js';
import { createHeldItemActionMotion, getHeldItemPosePreset } from '../emotes/HeldItemPoses.js';
import { LOCOMOTION_MOTION_IDS, LOCOMOTION_MOTION_LABELS } from '../emotes/locomotionMotions.js';
import { analyzeMotionBudget } from '../emotes/MotionBudget.js';
import { MOTION_POLISH_PRESETS } from '../emotes/MotionPolish.js';
import { DEFAULT_MOTION_TRANSITION, MOTION_EVENT_EFFECTS, MOTION_INTERPOLATION_MODES } from '../emotes/MotionStudio.js';
import { IK_LIMBS, IK_POSE_PRESETS, solveIKPose } from '../emotes/PoseIK.js';
import { POSE_PRESETS } from '../emotes/posePresets.js';
import { escapeHtml, sanitizeText } from '../utils/sanitize.js';

const POSE_CONTROL_DEFS = [
  { key: 'hips', label: 'Hips', limit: 1.2, axes: ['x', 'y', 'z'] },
  { key: 'spine', label: 'Spine', limit: 1.2, axes: ['x', 'y', 'z'] },
  { key: 'head', label: 'Head', limit: 1.2, axes: ['x', 'y', 'z'] },
  { key: 'leftUpperArm', label: 'L Upper Arm', limit: 1.75, axes: ['x', 'y', 'z'] },
  { key: 'leftLowerArm', label: 'L Forearm', limit: 1.75, axes: ['x', 'y', 'z'] },
  { key: 'leftHand', label: 'L Hand', limit: 1.5, axes: ['x', 'y', 'z'] },
  { key: 'rightUpperArm', label: 'R Upper Arm', limit: 1.75, axes: ['x', 'y', 'z'] },
  { key: 'rightLowerArm', label: 'R Forearm', limit: 1.75, axes: ['x', 'y', 'z'] },
  { key: 'rightHand', label: 'R Hand', limit: 1.5, axes: ['x', 'y', 'z'] },
  { key: 'leftUpperLeg', label: 'L Upper Leg', limit: 1.5, axes: ['x', 'y', 'z'] },
  { key: 'leftLowerLeg', label: 'L Lower Leg', limit: 1.75, axes: ['x', 'y', 'z'] },
  { key: 'leftFoot', label: 'L Foot', limit: 1.5, axes: ['x', 'y', 'z'] },
  { key: 'rightUpperLeg', label: 'R Upper Leg', limit: 1.5, axes: ['x', 'y', 'z'] },
  { key: 'rightLowerLeg', label: 'R Lower Leg', limit: 1.75, axes: ['x', 'y', 'z'] },
  { key: 'rightFoot', label: 'R Foot', limit: 1.5, axes: ['x', 'y', 'z'] }
];

const MIRROR_POSE_PAIRS = [
  ['leftUpperArm', 'rightUpperArm'],
  ['leftLowerArm', 'rightLowerArm'],
  ['leftHand', 'rightHand'],
  ['leftUpperLeg', 'rightUpperLeg'],
  ['leftLowerLeg', 'rightLowerLeg'],
  ['leftFoot', 'rightFoot']
];

const RIG_BONE_LABELS = Object.fromEntries(POSE_CONTROL_DEFS.map((def) => [def.key, def.label]));

const MATERIAL_MODE_LABELS = {
  source: 'Source',
  flat: 'Flat PBR',
  toon: 'Toon',
  unlit: 'Unlit',
  clay: 'Clay'
};

const INTERPOLATION_LABELS = {
  smooth: 'Smooth',
  linear: 'Linear',
  'ease-in': 'Ease in',
  'ease-out': 'Ease out',
  hold: 'Hold',
  snap: 'Snap'
};

const MOTION_EVENT_LABELS = {
  none: 'None',
  emote: 'Emote ring',
  motion: 'Motion burst',
  trail: 'Motion trail',
  impact: 'Impact sparks',
  equip: 'Equip sparkle',
  coin: 'Coin pop',
  switch: 'Switch flash',
  prop: 'Prop inspect',
  near: 'Near pulse'
};

const WORLD_ACTION_LABELS = {
  none: 'None',
  auto: 'Auto',
  toggle: 'Toggle',
  'color-cycle': 'Color cycle',
  message: 'Message',
  'jump-pad': 'Jump pad',
  collect: 'Collect'
};

export class UIController {
  constructor({ root, store, bus, registry, app }) {
    this.root = root;
    this.store = store;
    this.bus = bus;
    this.registry = registry;
    this.app = app;
    this.lastAvatarIds = '';
    this.lastChatIds = '';
    this.lastRigAssetId = '';
    this.lastMotionHash = '';
    this.lastMotionLibraryHash = '';
    this.lastImportedClipHash = '';
    this.lastActionLibraryHash = '';
    this.selectedMotionFrameIndex = 0;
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
      materialMode: this.root.querySelector('#material-mode'),
      showSkeleton: this.root.querySelector('#show-skeleton'),
      showRigAxes: this.root.querySelector('#show-rig-axes'),
      showSkinWeights: this.root.querySelector('#show-skin-weights'),
      saveRig: this.root.querySelector('#save-rig-preset'),
      resetRig: this.root.querySelector('#reset-rig-preset'),
      copyRig: this.root.querySelector('#copy-rig-preset'),
      clearRigMap: this.root.querySelector('#clear-rig-map'),
      rigBoneMap: this.root.querySelector('#rig-bone-map'),
      motionName: this.root.querySelector('#motion-name'),
      motionDuration: this.root.querySelector('#motion-duration'),
      motionFadeIn: this.root.querySelector('#motion-fade-in'),
      motionFadeOut: this.root.querySelector('#motion-fade-out'),
      motionLoop: this.root.querySelector('#motion-loop'),
      motionTime: this.root.querySelector('#motion-time'),
      motionFrameRate: this.root.querySelector('#motion-frame-rate'),
      motionInterpolation: this.root.querySelector('#motion-interpolation'),
      motionEventEffect: this.root.querySelector('#motion-event-effect'),
      motionEventBubble: this.root.querySelector('#motion-event-bubble'),
      motionTimeline: this.root.querySelector('#motion-timeline'),
      motionDopesheet: this.root.querySelector('#motion-dopesheet'),
      motionPrevFrame: this.root.querySelector('#motion-prev-frame'),
      motionNextFrame: this.root.querySelector('#motion-next-frame'),
      motionSnapKey: this.root.querySelector('#motion-snap-key'),
      motionNudgeKeyBack: this.root.querySelector('#motion-nudge-key-back'),
      motionNudgeKeyForward: this.root.querySelector('#motion-nudge-key-forward'),
      motionBakeGrid: this.root.querySelector('#motion-bake-grid'),
      motionPolishPreset: this.root.querySelector('#motion-polish-preset'),
      applyMotionPolish: this.root.querySelector('#apply-motion-polish'),
      motionPathPreview: this.root.querySelector('#motion-path-preview'),
      motionOnionSkin: this.root.querySelector('#motion-onion-skin'),
      motionBudget: this.root.querySelector('#motion-budget'),
      motionRootX: this.root.querySelector('#motion-root-x'),
      motionRootY: this.root.querySelector('#motion-root-y'),
      motionRootZ: this.root.querySelector('#motion-root-z'),
      motionRotX: this.root.querySelector('#motion-rot-x'),
      motionRotY: this.root.querySelector('#motion-rot-y'),
      motionRotZ: this.root.querySelector('#motion-rot-z'),
      motionScale: this.root.querySelector('#motion-scale'),
      mirrorMotionPose: this.root.querySelector('#mirror-motion-pose'),
      resetMotionPose: this.root.querySelector('#reset-motion-pose'),
      ikLimb: this.root.querySelector('#ik-limb'),
      ikReach: this.root.querySelector('#ik-reach'),
      ikHeight: this.root.querySelector('#ik-height'),
      ikSide: this.root.querySelector('#ik-side'),
      ikBend: this.root.querySelector('#ik-bend'),
      applyIkPose: this.root.querySelector('#apply-ik-pose'),
      poseMaskGrid: this.root.querySelector('#pose-mask-grid'),
      poseMaskFromValues: this.root.querySelector('#pose-mask-from-values'),
      poseMaskAll: this.root.querySelector('#pose-mask-all'),
      poseMaskClear: this.root.querySelector('#pose-mask-clear'),
      motionJsonInput: this.root.querySelector('#motion-json-input'),
      motionBvhFile: this.root.querySelector('#motion-bvh-file'),
      motionAssetFile: this.root.querySelector('#motion-asset-file'),
      motionAssetClips: this.root.querySelector('#motion-asset-clips'),
      motionFrames: this.root.querySelector('#motion-frames'),
      motionLibrary: this.root.querySelector('#motion-library'),
      captureRuntimeFrame: this.root.querySelector('#capture-runtime-frame'),
      captureRuntimeTake: this.root.querySelector('#capture-runtime-take'),
      actionName: this.root.querySelector('#action-name'),
      actionBubble: this.root.querySelector('#action-bubble'),
      actionEffect: this.root.querySelector('#action-effect'),
      actionHeldItem: this.root.querySelector('#action-held-item'),
      actionWorldTarget: this.root.querySelector('#action-world-target'),
      actionWorldAction: this.root.querySelector('#action-world-action'),
      applyHeldItemPose: this.root.querySelector('#apply-held-item-pose'),
      applyHeldItemClip: this.root.querySelector('#apply-held-item-clip'),
      actionJsonInput: this.root.querySelector('#action-json-input'),
      actionLibrary: this.root.querySelector('#action-library'),
      undoMotion: this.root.querySelector('#undo-motion'),
      redoMotion: this.root.querySelector('#redo-motion'),
      updateMotionFrame: this.root.querySelector('#update-motion-frame'),
      duplicateMotionFrame: this.root.querySelector('#duplicate-motion-frame'),
      heldItem: this.root.querySelector('#held-item'),
      renderQuality: this.root.querySelector('#render-quality'),
      armDrop: this.root.querySelector('#rig-arm-drop'),
      armX: this.root.querySelector('#rig-arm-x'),
      armY: this.root.querySelector('#rig-arm-y'),
      armZ: this.root.querySelector('#rig-arm-z'),
      walkSwing: this.root.querySelector('#rig-walk-swing'),
      walkStride: this.root.querySelector('#rig-walk-stride'),
      kneeLift: this.root.querySelector('#rig-knee-lift'),
      footRoll: this.root.querySelector('#rig-foot-roll'),
      hipBounce: this.root.querySelector('#rig-hip-bounce'),
      bodyLean: this.root.querySelector('#rig-body-lean'),
      idleAmount: this.root.querySelector('#rig-idle'),
      loading: this.root.querySelector('#loading-line'),
      errors: this.root.querySelector('#error-line'),
      toast: this.root.querySelector('#toast'),
      mobileStick: this.root.querySelector('#move-stick'),
      mobileKnob: this.root.querySelector('#move-knob')
    };
    this.nodes.motionFrameRate.value = this.readStoredMotionFrameRate();
    this.poseInputs = this.collectPoseInputs();
    this.poseMaskInputs = this.collectPoseMaskInputs();
    this.bind();
    document.addEventListener('keydown', (event) => this.handleKeyboardShortcut(event));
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
          <input id="avatar-file" type="file" accept=".glb,.gltf,.vrm,.fbx,.zip" />
          <span>Drop GLB / glTF / VRM / FBX / ZIP</span>
        </label>
        <p id="error-line" class="inline-error"></p>
      </section>

      <section class="hud hud-right" aria-label="Network and chat">
        <div class="tabs">
          <button class="tab is-active" data-tab="room">Room</button>
          <button class="tab" data-tab="chat">Chat</button>
          <button class="tab" data-tab="rig">Rig</button>
          <button class="tab" data-tab="make">Make</button>
          <button class="tab" data-tab="debug">Debug</button>
        </div>

        <div class="tab-panel is-active" data-panel="room">
          <div class="status-row">
            <span id="network-state" class="status-pill">offline</span>
            <span>Score <strong id="score-value">0</strong></span>
          </div>
          <label class="field">
            <span>Held item</span>
            <select id="held-item">
              ${HELD_ITEMS.map((item) => `<option value="${item.id}">${item.label}</option>`).join('')}
            </select>
          </label>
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
          <label class="field">
            <span>Material mode</span>
            <select id="material-mode">
              ${MATERIAL_MODES.map((mode) => `<option value="${mode}">${MATERIAL_MODE_LABELS[mode] || mode}</option>`).join('')}
            </select>
          </label>
          <label class="toggle-row">
            <input id="show-skeleton" type="checkbox" />
            <span>Show skeleton</span>
          </label>
          <label class="toggle-row">
            <input id="show-rig-axes" type="checkbox" />
            <span>Show rig axes</span>
          </label>
          <label class="toggle-row">
            <input id="show-skin-weights" type="checkbox" />
            <span>Show skin weights</span>
          </label>
          <div class="rig-actions">
            <button id="save-rig-preset">Save preset</button>
            <button id="reset-rig-preset">Reset</button>
            <button id="copy-rig-preset">Copy JSON</button>
          </div>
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
              <span>Stride</span>
              <input id="rig-walk-stride" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Knee lift</span>
              <input id="rig-knee-lift" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Foot roll</span>
              <input id="rig-foot-roll" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Hip bounce</span>
              <input id="rig-hip-bounce" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Body lean</span>
              <input id="rig-body-lean" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
            <label>
              <span>Idle motion</span>
              <input id="rig-idle" type="range" min="0" max="2" step="0.05" value="1" />
            </label>
          </div>
          <div class="section-head">
            <strong>Retarget Map</strong>
            <span>humanoid bones</span>
          </div>
          <div id="rig-bone-map" class="rig-bone-map-editor"></div>
          <button id="clear-rig-map" class="wide-button" type="button">Clear bone overrides</button>
          <div id="rig-summary" class="rig-summary"></div>
        </div>

        <div class="tab-panel" data-panel="make">
          <label class="field">
            <span>Motion name</span>
            <input id="motion-name" maxlength="48" autocomplete="off" />
          </label>
          <div class="motion-grid">
            <label class="field">
              <span>Duration</span>
              <input id="motion-duration" type="number" min="0.25" max="12" step="0.05" />
            </label>
            <label class="field">
              <span>Fade in</span>
              <input id="motion-fade-in" type="number" min="0" max="2" step="0.05" />
            </label>
            <label class="field">
              <span>Fade out</span>
              <input id="motion-fade-out" type="number" min="0" max="2" step="0.05" />
            </label>
            <label class="field">
              <span>Frame time</span>
              <input id="motion-time" type="number" min="0" max="12" step="0.05" />
            </label>
            <label class="field">
              <span>Frame grid</span>
              <input id="motion-frame-rate" type="number" min="4" max="60" step="1" value="12" />
            </label>
            <label class="field">
              <span>Curve</span>
              <select id="motion-interpolation">
                ${MOTION_INTERPOLATION_MODES.map(
                  (mode) => `<option value="${mode}">${INTERPOLATION_LABELS[mode] || mode}</option>`
                ).join('')}
              </select>
            </label>
            <label class="field">
              <span>Frame FX</span>
              <select id="motion-event-effect">
                ${MOTION_EVENT_EFFECTS.map((effect) => `<option value="${effect}">${MOTION_EVENT_LABELS[effect] || effect}</option>`).join('')}
              </select>
            </label>
            <label class="field">
              <span>Frame bubble</span>
              <input id="motion-event-bubble" maxlength="96" autocomplete="off" placeholder="Optional marker text" />
            </label>
          </div>
          <label class="toggle-row">
            <input id="motion-loop" type="checkbox" />
            <span>Loop playback</span>
          </label>
          <label class="field">
            <span>Timeline preview</span>
            <input id="motion-timeline" type="range" min="0" max="2.4" step="0.05" value="0" />
          </label>
          <div class="motion-frame-tools">
            <button id="motion-prev-frame" type="button">Prev</button>
            <button id="motion-next-frame" type="button">Next</button>
            <button id="motion-snap-key" type="button">Snap key</button>
            <button id="motion-nudge-key-back" type="button">Key -1</button>
            <button id="motion-nudge-key-forward" type="button">Key +1</button>
            <button id="motion-bake-grid" type="button">Bake grid</button>
          </div>
          <div id="motion-dopesheet" class="motion-dopesheet" aria-label="Motion dope sheet"></div>
          <label class="toggle-row">
            <input id="motion-path-preview" type="checkbox" />
            <span>3D path preview</span>
          </label>
          <label class="toggle-row">
            <input id="motion-onion-skin" type="checkbox" />
            <span>Onion skin poses</span>
          </label>
          <button id="preview-motion-frame" class="wide-button">Preview timeline frame</button>
          <div class="motion-sliders">
            <label><span>Root X</span><input id="motion-root-x" type="range" min="-2" max="2" step="0.05" value="0" /></label>
            <label><span>Root Y</span><input id="motion-root-y" type="range" min="-1" max="2" step="0.05" value="0" /></label>
            <label><span>Root Z</span><input id="motion-root-z" type="range" min="-2" max="2" step="0.05" value="0" /></label>
            <label><span>Lean X</span><input id="motion-rot-x" type="range" min="-2" max="2" step="0.05" value="0" /></label>
            <label><span>Turn Y</span><input id="motion-rot-y" type="range" min="-6.28" max="6.28" step="0.05" value="0" /></label>
            <label><span>Tilt Z</span><input id="motion-rot-z" type="range" min="-2" max="2" step="0.05" value="0" /></label>
            <label><span>Scale</span><input id="motion-scale" type="range" min="0.25" max="2" step="0.01" value="1" /></label>
          </div>
          <div class="section-head">
            <strong>Bone Pose</strong>
            <span>keyed</span>
          </div>
          <div class="section-head compact-head">
            <strong>Motion Templates</strong>
            <span>editable</span>
          </div>
          <div class="motion-template-row">
            ${BUILTIN_MOTION_IDS.map((id) => `<button type="button" data-motion-template="${id}">${EMOTE_LABELS[id] || id}</button>`).join('')}
          </div>
          <div class="motion-template-row compact">
            ${LOCOMOTION_MOTION_IDS.map((id) => `<button type="button" data-locomotion-template="${id}">${LOCOMOTION_MOTION_LABELS[id] || id}</button>`).join('')}
          </div>
          <div class="pose-presets">
            ${POSE_PRESETS.map((preset) => `<button type="button" data-pose-preset="${preset.id}">${preset.label}</button>`).join('')}
          </div>
          <div class="pose-action-row">
            <button id="mirror-motion-pose" type="button">Mirror pose</button>
            <button id="reset-motion-pose" type="button">Reset pose</button>
          </div>
          <div class="section-head compact-head">
            <strong>Motion Polish</strong>
            <span>arcs</span>
          </div>
          <div class="motion-grid">
            <label class="field">
              <span>Preset</span>
              <select id="motion-polish-preset">
                ${MOTION_POLISH_PRESETS.map((preset) => `<option value="${preset.id}">${preset.label}</option>`).join('')}
              </select>
            </label>
            <button id="apply-motion-polish" type="button">Polish motion</button>
          </div>
          <div class="section-head compact-head">
            <strong>IK Assist</strong>
            <span>limb target</span>
          </div>
          <div class="ik-assist-grid">
            <label class="field">
              <span>Limb</span>
              <select id="ik-limb">
                ${IK_LIMBS.map((limb) => `<option value="${limb.id}">${limb.label}</option>`).join('')}
              </select>
            </label>
            <label><span>Reach</span><input id="ik-reach" type="range" min="0" max="1" step="0.05" value="0.75" /></label>
            <label><span>Height</span><input id="ik-height" type="range" min="-1" max="1" step="0.05" value="0" /></label>
            <label><span>Side</span><input id="ik-side" type="range" min="-1" max="1" step="0.05" value="0" /></label>
            <label><span>Bend</span><input id="ik-bend" type="range" min="-1" max="1" step="0.05" value="0.35" /></label>
            <button id="apply-ik-pose" type="button">Apply IK</button>
          </div>
          <div class="ik-preset-row">
            ${IK_POSE_PRESETS.map((preset) => `<button type="button" data-ik-preset="${preset.id}">${preset.label}</button>`).join('')}
          </div>
          <div class="section-head compact-head">
            <strong>Pose Mask</strong>
            <span>keyed bones</span>
          </div>
          <div class="pose-mask-tools">
            <button id="pose-mask-from-values" type="button">Mask changed</button>
            <button id="pose-mask-all" type="button">Mask all</button>
            <button id="pose-mask-clear" type="button">Clear mask</button>
          </div>
          <div id="pose-mask-grid" class="pose-mask-grid">
            ${POSE_CONTROL_DEFS.map(
              (def) => `
                <label>
                  <input data-pose-mask="${def.key}" type="checkbox" />
                  <span>${def.label}</span>
                </label>`
            ).join('')}
          </div>
          <div class="pose-control-grid">
            ${POSE_CONTROL_DEFS.map(
              (def) => `
                <fieldset class="pose-control-cell">
                  <legend>${def.label}</legend>
                  ${def.axes
                    .map(
                      (axis) => `
                        <label>
                          <span>${axis.toUpperCase()}</span>
                          <input id="motion-pose-${def.key}-${axis}" data-pose-control="${def.key}:${axis}" type="range" min="${-def.limit}" max="${def.limit}" step="0.05" value="0" />
                        </label>`
                    )
                    .join('')}
                </fieldset>`
            ).join('')}
          </div>
          <div class="rig-actions">
            <button id="capture-motion-frame">Capture frame</button>
            <button id="capture-runtime-frame" type="button">Live key</button>
            <button id="capture-runtime-take" type="button">Live take</button>
            <button id="update-motion-frame">Update key</button>
            <button id="duplicate-motion-frame">Duplicate key</button>
            <button id="undo-motion" type="button">Undo</button>
            <button id="redo-motion" type="button">Redo</button>
            <button id="play-motion">Play motion</button>
            <button id="copy-motion-json">Copy JSON</button>
          </div>
          <div class="section-head">
            <strong>Motion Budget</strong>
            <span>P2P / UGC</span>
          </div>
          <div id="motion-budget" class="motion-budget"></div>
          <button id="save-motion-library" class="wide-button">Save motion to library</button>
          <button id="reset-motion" class="wide-button">Reset motion draft</button>
          <label class="field">
            <span>Motion JSON</span>
            <textarea id="motion-json-input" spellcheck="false" placeholder="Paste motion JSON"></textarea>
          </label>
          <button id="load-motion-json" class="wide-button">Load motion JSON</button>
          <label class="drop-zone motion-drop-zone">
            <input id="motion-bvh-file" type="file" accept=".bvh" />
            <span>Import BVH motion</span>
          </label>
          <label class="drop-zone motion-drop-zone">
            <input id="motion-asset-file" type="file" accept=".glb,.gltf,.vrm,.fbx,.zip" />
            <span>Import GLB/FBX/ZIP clip asset</span>
          </label>
          <div class="section-head compact-head">
            <strong>Imported Clips</strong>
            <span>session</span>
          </div>
          <div id="motion-asset-clips" class="motion-library">
            <p class="empty-note">Imported animation clips appear here for this session.</p>
          </div>
          <div class="section-head">
            <strong>Motion Library</strong>
            <span>local</span>
          </div>
          <div id="motion-library" class="motion-library"></div>
          <div class="section-head">
            <strong>Action Macro</strong>
            <span>motion + fx</span>
          </div>
          <label class="field">
            <span>Action name</span>
            <input id="action-name" maxlength="48" autocomplete="off" placeholder="Festival wave" />
          </label>
          <label class="field">
            <span>Bubble</span>
            <input id="action-bubble" maxlength="96" autocomplete="off" placeholder="Optional overhead text" />
          </label>
          <div class="motion-grid">
            <label class="field">
              <span>Effect</span>
              <select id="action-effect">
                ${MOTION_EVENT_EFFECTS.filter((effect) => effect !== 'none')
                  .map((effect) => `<option value="${effect}">${MOTION_EVENT_LABELS[effect] || effect}</option>`)
                  .join('')}
              </select>
            </label>
            <label class="field">
              <span>Held item</span>
              <select id="action-held-item">
                ${HELD_ITEMS.map((item) => `<option value="${item.id}">${item.label}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="motion-grid">
            <label class="field">
              <span>World target</span>
              <select id="action-world-target">
                ${this.worldTargetOptions()}
              </select>
            </label>
            <label class="field">
              <span>World action</span>
              <select id="action-world-action">
                ${Object.entries(WORLD_ACTION_LABELS)
                  .map(([id, label]) => `<option value="${id}">${label}</option>`)
                  .join('')}
              </select>
            </label>
          </div>
          <div class="rig-actions">
            <button id="apply-held-item-pose" type="button">Item pose key</button>
            <button id="apply-held-item-clip" type="button">Item action clip</button>
            <button id="run-action-draft">Run draft</button>
            <button id="save-action-macro">Save macro</button>
            <button id="reset-action-fields">Clear</button>
            <button id="copy-action-json">Copy JSON</button>
            <button id="load-action-json">Load JSON</button>
          </div>
          <label class="field">
            <span>Action JSON</span>
            <textarea id="action-json-input" spellcheck="false" placeholder="Paste action macro JSON"></textarea>
          </label>
          <div id="action-library" class="motion-library"></div>
          <div id="motion-frames" class="motion-frames"></div>
        </div>

        <div class="tab-panel" data-panel="debug">
          <label class="field">
            <span>Render quality</span>
            <select id="render-quality">
              ${Object.entries(RENDER_PROFILES)
                .map(([id, profile]) => `<option value="${id}">${profile.label}</option>`)
                .join('')}
            </select>
          </label>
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

  worldTargetOptions() {
    const targets = this.app.listWorldActionTargets?.() || [];
    return targets
      .map((target) => {
        const label = target.id === 'none'
          ? target.name
          : `${target.name || target.id} / ${WORLD_ACTION_LABELS[target.action] || target.action}`;
        return `<option value="${escapeHtml(target.id)}">${escapeHtml(label)}</option>`;
      })
      .join('');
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
    this.nodes.heldItem.addEventListener('change', () => this.app.setHeldItem(this.nodes.heldItem.value));
    this.nodes.renderQuality.addEventListener('change', () => this.app.setRenderQuality(this.nodes.renderQuality.value));
    this.nodes.rigProfile.addEventListener('change', () => {
      this.app.setRigProfile(this.nodes.rigProfile.value);
      this.renderRig();
    });
    this.nodes.materialMode.addEventListener('change', () => {
      this.app.setMaterialMode(this.nodes.materialMode.value);
      this.renderRig();
    });
    this.nodes.showSkeleton.addEventListener('change', () => {
      this.app.toggleSkeleton(this.nodes.showSkeleton.checked);
    });
    this.nodes.showRigAxes.addEventListener('change', () => {
      this.app.toggleRigAxes(this.nodes.showRigAxes.checked);
      this.renderRig();
    });
    this.nodes.showSkinWeights.addEventListener('change', () => {
      this.app.toggleSkinWeights(this.nodes.showSkinWeights.checked);
      this.renderRig();
    });
    this.nodes.saveRig.addEventListener('click', () => {
      this.app.saveRigPreset();
      this.renderRig();
    });
    this.nodes.resetRig.addEventListener('click', () => {
      this.app.resetRigPreset();
      this.renderRig();
    });
    this.nodes.copyRig.addEventListener('click', () => this.copyRigPreset());
    this.nodes.clearRigMap.addEventListener('click', () => {
      this.app.clearRigBoneMap();
      this.renderRig();
    });
    this.nodes.rigBoneMap.addEventListener('change', (event) => {
      const select = event.target.closest('[data-rig-bone-slot]');
      if (!select) return;
      this.app.setRigBoneMap({ [select.dataset.rigBoneSlot]: select.value });
      this.renderRig();
    });
    [
      this.nodes.armDrop,
      this.nodes.armX,
      this.nodes.armY,
      this.nodes.armZ,
      this.nodes.walkSwing,
      this.nodes.walkStride,
      this.nodes.kneeLift,
      this.nodes.footRoll,
      this.nodes.hipBounce,
      this.nodes.bodyLean,
      this.nodes.idleAmount
    ].forEach((input) => {
      input.addEventListener('input', () => this.applyRigTuning());
    });
    [this.nodes.motionName, this.nodes.motionDuration, this.nodes.motionFadeIn, this.nodes.motionFadeOut, this.nodes.motionLoop].forEach((input) => {
      input.addEventListener('input', () => {
        this.updateMotionDraft();
        this.renderMotion();
      });
    });
    this.nodes.motionFrameRate.addEventListener('input', () => {
      this.nodes.motionFrameRate.value = this.readMotionFrameRate();
      this.writeMotionFrameRate();
      this.applyMotionFrameStep(this.app.getMotionDraft?.()?.duration);
    });
    this.nodes.motionTimeline.addEventListener('input', () => {
      this.nodes.motionTime.value = this.formatFrameTime(Number(this.nodes.motionTimeline.value));
      this.updateMotionDopesheetCursor(Number(this.nodes.motionTimeline.value), this.app.getMotionDraft?.()?.duration);
      this.app.refreshMotionPathPreview(Number(this.nodes.motionTimeline.value));
    });
    this.nodes.motionPrevFrame.addEventListener('click', () => this.stepMotionTime(-1));
    this.nodes.motionNextFrame.addEventListener('click', () => this.stepMotionTime(1));
    this.nodes.motionSnapKey.addEventListener('click', () => this.snapSelectedMotionFrameToGrid());
    this.nodes.motionNudgeKeyBack.addEventListener('click', () => this.shiftSelectedMotionFrame(-1));
    this.nodes.motionNudgeKeyForward.addEventListener('click', () => this.shiftSelectedMotionFrame(1));
    this.nodes.motionBakeGrid.addEventListener('click', () => this.bakeMotionToGrid());
    this.nodes.motionPathPreview.addEventListener('change', () => {
      this.app.setMotionPathPreview(this.nodes.motionPathPreview.checked);
    });
    this.nodes.motionOnionSkin.addEventListener('change', () => {
      this.app.setMotionOnionSkin(this.nodes.motionOnionSkin.checked);
    });
    this.root.querySelector('#preview-motion-frame').addEventListener('click', () => {
      this.app.previewMotionAt(Number(this.nodes.motionTimeline.value));
    });
    this.root.querySelectorAll('[data-pose-preset]').forEach((button) => {
      button.addEventListener('click', () => this.applyPosePreset(button.dataset.posePreset));
    });
    this.root.querySelectorAll('[data-motion-template]').forEach((button) => {
      button.addEventListener('click', () => this.loadMotionTemplate(button.dataset.motionTemplate));
    });
    this.root.querySelectorAll('[data-locomotion-template]').forEach((button) => {
      button.addEventListener('click', () => this.loadLocomotionTemplate(button.dataset.locomotionTemplate));
    });
    this.nodes.applyMotionPolish.addEventListener('click', () => this.applyMotionPolish());
    this.nodes.mirrorMotionPose.addEventListener('click', () => this.mirrorMotionPose());
    this.nodes.resetMotionPose.addEventListener('click', () => this.resetMotionPose());
    this.nodes.applyIkPose.addEventListener('click', () => this.applyIKPose());
    this.root.querySelectorAll('[data-ik-preset]').forEach((button) => {
      button.addEventListener('click', () => this.applyIKPose(button.dataset.ikPreset));
    });
    [this.nodes.ikLimb, this.nodes.ikReach, this.nodes.ikHeight, this.nodes.ikSide, this.nodes.ikBend].forEach((input) => {
      input.addEventListener('input', () => this.previewIKTarget());
      input.addEventListener('change', () => this.previewIKTarget());
    });
    this.nodes.poseMaskFromValues.addEventListener('click', () => {
      this.setPoseMaskInputs(this.activePoseKeys(this.poseFromInputs()), { force: true });
      this.toast('Pose mask updated', 'neutral');
    });
    this.nodes.poseMaskAll.addEventListener('click', () => {
      this.setPoseMaskInputs(POSE_CONTROL_DEFS.map((def) => def.key), { force: true });
      this.toast('Pose mask all bones', 'neutral');
    });
    this.nodes.poseMaskClear.addEventListener('click', () => {
      this.setPoseMaskInputs([], { force: true });
      this.toast('Pose mask cleared', 'neutral');
    });
    this.root.querySelectorAll('[data-pose-control]').forEach((input) => {
      input.addEventListener('input', () => {
        const bone = input.dataset.poseControl?.split(':')?.[0];
        if (!bone || !this.poseMaskInputs?.has(bone)) return;
        if (Math.abs(Number(input.value) || 0) > 0.001) this.poseMaskInputs.get(bone).checked = true;
      });
    });
    this.root.querySelector('#capture-motion-frame').addEventListener('click', () => {
      const frame = this.motionFrameFromInputs();
      const motion = this.app.addMotionFrame(frame);
      this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(motion, frame.time);
      this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, motion, { render: false, toast: false });
      this.renderMotion(true);
    });
    this.nodes.captureRuntimeFrame.addEventListener('click', () => this.captureRuntimeMotionFrame());
    this.nodes.captureRuntimeTake.addEventListener('click', () => this.captureRuntimeMotionTake());
    this.nodes.updateMotionFrame.addEventListener('click', () => {
      const frame = this.motionFrameFromInputs();
      const motion = this.app.updateMotionFrame(this.selectedMotionFrameIndex, frame);
      this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(motion, frame.time);
      this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, motion, { render: false, toast: false });
      this.renderMotion(true);
    });
    this.nodes.duplicateMotionFrame.addEventListener('click', () => {
      const result = this.app.duplicateMotionFrame(this.selectedMotionFrameIndex);
      this.selectedMotionFrameIndex = result.index ?? this.selectedMotionFrameIndex;
      this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, result.motion, { render: false, toast: false });
      this.renderMotion(true);
    });
    this.nodes.undoMotion.addEventListener('click', () => this.restoreMotionFromHistory('undo'));
    this.nodes.redoMotion.addEventListener('click', () => this.restoreMotionFromHistory('redo'));
    this.root.querySelector('#play-motion').addEventListener('click', () => this.app.playMotionDraft());
    this.root.querySelector('#copy-motion-json').addEventListener('click', () => this.copyMotionJson());
    this.root.querySelector('#save-motion-library').addEventListener('click', () => {
      this.app.saveMotionToLibrary();
      this.renderMotion(true);
    });
    this.root.querySelector('#reset-motion').addEventListener('click', () => {
      this.app.resetMotionDraft();
      this.renderMotion(true);
    });
    this.root.querySelector('#load-motion-json').addEventListener('click', () => {
      this.runAction(() => {
        this.app.importMotionDraft(this.nodes.motionJsonInput.value);
        this.renderMotion(true);
      });
    });
    this.nodes.motionBvhFile.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) this.runAction(async () => {
        const result = await this.app.importBvhMotionFile(file, this.readMotionFrameRate());
        if (result?.motion) {
          this.selectedMotionFrameIndex = 0;
          this.loadMotionFrameIntoInputs(0, result.motion, { render: false, toast: false, force: true });
          this.renderMotion(true);
        }
      });
      event.target.value = '';
    });
    this.nodes.motionAssetFile.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) this.runAction(async () => {
        const result = await this.app.importAnimationAssetFile(file, this.readMotionFrameRate());
        if (result?.motion) {
          this.selectedMotionFrameIndex = 0;
          this.loadMotionFrameIntoInputs(0, result.motion, { render: false, toast: false, force: true });
          this.renderMotion(true);
        }
      });
      event.target.value = '';
    });
    this.nodes.applyHeldItemPose.addEventListener('click', () => this.applyHeldItemPose());
    this.nodes.applyHeldItemClip.addEventListener('click', () => this.applyHeldItemActionClip());
    this.nodes.actionWorldTarget.addEventListener('change', () => {
      this.nodes.actionWorldAction.value = this.nodes.actionWorldTarget.value === 'none' ? 'none' : 'auto';
    });
    this.root.querySelector('#run-action-draft').addEventListener('click', () => {
      this.app.runActionMacroDraft(this.actionMacroFromInputs());
      this.renderActionMacros(true);
    });
    this.root.querySelector('#save-action-macro').addEventListener('click', () => {
      this.app.saveActionMacroDraft(this.actionMacroFromInputs());
      this.renderActionMacros(true);
    });
    this.root.querySelector('#reset-action-fields').addEventListener('click', () => {
      this.nodes.actionName.value = '';
      this.nodes.actionBubble.value = '';
      this.nodes.actionEffect.value = 'motion';
      this.nodes.actionHeldItem.value = this.store.get().localPlayer?.heldItemId || 'none';
      this.nodes.actionWorldTarget.value = 'none';
      this.nodes.actionWorldAction.value = 'none';
      this.renderActionMacros(true);
    });
    this.root.querySelector('#copy-action-json').addEventListener('click', () => this.copyActionJson());
    this.root.querySelector('#load-action-json').addEventListener('click', () => {
      this.runAction(() => {
        const result = this.app.importActionMacroJson(this.nodes.actionJsonInput.value);
        if (result?.macro) this.loadActionMacroIntoInputs(result.macro);
        this.renderActionMacros(true);
      });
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
      walkStride: Number(this.nodes.walkStride.value),
      kneeLift: Number(this.nodes.kneeLift.value),
      footRoll: Number(this.nodes.footRoll.value),
      hipBounce: Number(this.nodes.hipBounce.value),
      bodyLean: Number(this.nodes.bodyLean.value),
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

  handleKeyboardShortcut(event) {
    if (!this.isMakePanelActive()) return;
    if (this.isTextEntryTarget(event.target)) return;
    const key = String(event.key || '').toLowerCase();
    const primary = event.ctrlKey || event.metaKey;
    if (!primary) return;
    if (key === 'z') {
      event.preventDefault();
      this.restoreMotionFromHistory(event.shiftKey ? 'redo' : 'undo');
    } else if (key === 'y') {
      event.preventDefault();
      this.restoreMotionFromHistory('redo');
    }
  }

  isMakePanelActive() {
    return this.root.querySelector('[data-panel="make"]')?.classList.contains('is-active') ?? false;
  }

  isTextEntryTarget(target) {
    if (!target || target === document.body) return false;
    if (target.tagName === 'TEXTAREA') return true;
    if (target.tagName !== 'INPUT') return false;
    return ['text', 'number', 'search', 'url', 'email', 'password', ''].includes(String(target.type || '').toLowerCase());
  }

  render(state) {
    if (document.activeElement !== this.nodes.name) this.nodes.name.value = state.localPlayer?.name || '';
    if (document.activeElement !== this.nodes.heldItem) this.nodes.heldItem.value = state.localPlayer?.heldItemId || 'none';
    if (document.activeElement !== this.nodes.renderQuality) {
      this.nodes.renderQuality.value = state.settings?.renderQuality || state.debug?.quality || 'balanced';
    }
    if (document.activeElement !== this.nodes.motionPathPreview) {
      this.nodes.motionPathPreview.checked = Boolean(state.settings?.motionPathPreview);
    }
    if (document.activeElement !== this.nodes.motionOnionSkin) {
      this.nodes.motionOnionSkin.checked = Boolean(state.settings?.motionOnionSkin);
    }
    this.renderAvatars(state);
    this.renderAssetStatus(state);
    this.renderPlayers(state);
    this.renderChat(state);
    this.renderNetwork(state);
    this.renderRig();
    this.renderMotion();
    this.renderActionMacros();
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
        button.dataset.avatarId = asset.id;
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
      {
        id: local?.id,
        name: `${local?.name || 'Local'} (you)`,
        avatarId: local?.avatarId,
        heldItemId: local?.heldItemId,
        local: true
      },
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
        avatar.textContent = [peer.avatarId, peer.heldItemId && peer.heldItemId !== 'none' ? `holding ${peer.heldItemId}` : '']
          .filter(Boolean)
          .join(' / ');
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
      ['RTT', state.network.latencyMs == null ? '-' : `${state.network.latencyMs} ms`],
      ['Render', debug.quality || state.settings?.renderQuality || 'balanced'],
      ['Surface', debug.surface || 'floor'],
      ['Overlay', debug.motionOverlay || 'hidden'],
      ['FX', debug.effects || 0],
      ['Trails', debug.trails || 0],
      ['Footsteps', debug.footsteps || 0],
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
    if (summary.assetId !== this.lastRigAssetId) {
      this.lastRigAssetId = summary.assetId;
      if (this.nodes.showSkeleton.checked) this.app.toggleSkeleton(true);
      if (this.nodes.showRigAxes.checked) this.app.toggleRigAxes(true);
      if (this.nodes.showSkinWeights.checked) this.app.toggleSkinWeights(true);
    }
    if (document.activeElement !== this.nodes.showRigAxes) {
      this.nodes.showRigAxes.checked = Boolean(summary.axisOverlay?.visible);
    }
    if (document.activeElement !== this.nodes.showSkinWeights) {
      this.nodes.showSkinWeights.checked = Boolean(summary.skinWeightOverlay?.requested);
    }
    if (this.nodes.rigProfile.value !== summary.profile) {
      this.nodes.rigProfile.value = summary.profile || 'relaxed';
    }
    if (this.nodes.materialMode.value !== summary.materials?.mode) {
      this.nodes.materialMode.value = summary.materials?.mode || 'source';
    }
    if (document.activeElement !== this.nodes.armDrop) this.nodes.armDrop.value = summary.tuning?.armDrop ?? 1;
    if (document.activeElement !== this.nodes.armX) this.nodes.armX.value = summary.tuning?.armX ?? 0.15;
    if (document.activeElement !== this.nodes.armY) this.nodes.armY.value = summary.tuning?.armY ?? 0.95;
    if (document.activeElement !== this.nodes.armZ) this.nodes.armZ.value = summary.tuning?.armZ ?? 0.45;
    if (document.activeElement !== this.nodes.walkSwing) this.nodes.walkSwing.value = summary.tuning?.walkSwing ?? 1;
    if (document.activeElement !== this.nodes.walkStride) this.nodes.walkStride.value = summary.tuning?.walkStride ?? 1;
    if (document.activeElement !== this.nodes.kneeLift) this.nodes.kneeLift.value = summary.tuning?.kneeLift ?? 1;
    if (document.activeElement !== this.nodes.footRoll) this.nodes.footRoll.value = summary.tuning?.footRoll ?? 1;
    if (document.activeElement !== this.nodes.hipBounce) this.nodes.hipBounce.value = summary.tuning?.hipBounce ?? 1;
    if (document.activeElement !== this.nodes.bodyLean) this.nodes.bodyLean.value = summary.tuning?.bodyLean ?? 1;
    if (document.activeElement !== this.nodes.idleAmount) this.nodes.idleAmount.value = summary.tuning?.idle ?? 1;
    this.renderRigBoneMap(summary);
    const chips = [
      ['Type', summary.type],
      ['Bones', summary.boneCount],
      ['Mapped', `${summary.mappedBoneCount || 0}/${RIG_BONE_KEYS.length}`],
      ['Skinned', summary.skinnedMeshCount],
      ['Meshes', summary.meshCount],
      ['Verts', summary.skinStats?.totalVertices || 0],
      ['Morphs', summary.morphTargetCount],
      ['Expr', summary.expressions?.mappedCount || 0],
      ['Mats', summary.materials?.materialCount || 0],
      ['Tex', summary.materials?.textureCount || 0],
      ['Axes', summary.axisOverlay?.visible ? summary.axisOverlay.helperCount : 'off'],
      ['Weights', summary.skinWeightOverlay?.visible ? summary.skinWeightOverlay.helperCount : 'off'],
      ['Clips', summary.animationClips?.length || 0],
      ['Loc', summary.locomotionMotion?.active ? `${summary.locomotionMotion.template}:${summary.locomotionMotion.weight}` : summary.locomotionMotion?.template || 'idle'],
      ['Layer', summary.secondaryMotion?.active ? summary.secondaryMotion.intensity : summary.secondaryMotion?.skippedByClip ? 'clip' : 'idle'],
      ['Anim', summary.animation?.activeSemantic || summary.animation?.active || 'procedural']
    ];
    const wrap = document.createElement('div');
    wrap.className = 'rig-summary-inner';
    const preset = document.createElement('p');
    preset.className = 'rig-preset';
    preset.textContent = `${summary.assetName || summary.assetId} / ${summary.presetSource || 'runtime'} preset`;
    wrap.append(preset);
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
    missing.className = summary.warnings?.length ? 'rig-warning' : 'rig-ok';
    missing.textContent = summary.warnings?.length ? summary.warnings.join(' ') : 'Core humanoid bones and skinned mesh are usable.';
    wrap.append(missing);

    const axes = document.createElement('div');
    axes.className = 'rig-list';
    const axesTitle = document.createElement('strong');
    axesTitle.textContent = 'Rig axes';
    const axesText = document.createElement('span');
    axesText.textContent = summary.axisOverlay?.visible
      ? `${summary.axisOverlay.helperCount || 0} mapped local XYZ axes visible`
      : 'Hidden; enable Show rig axes to inspect local bone orientation.';
    axes.append(axesTitle, axesText);
    wrap.append(axes);

    const footContact = document.createElement('div');
    footContact.className = 'rig-list';
    const footContactTitle = document.createElement('strong');
    footContactTitle.textContent = 'Foot contact';
    const footContactText = document.createElement('span');
    footContactText.textContent = this.formatFootContactSummary(summary);
    footContact.append(footContactTitle, footContactText);
    wrap.append(footContact);

    const locomotionMotion = document.createElement('div');
    locomotionMotion.className = 'rig-list';
    const locomotionMotionTitle = document.createElement('strong');
    locomotionMotionTitle.textContent = 'Locomotion motion';
    const locomotionMotionText = document.createElement('span');
    locomotionMotionText.textContent = this.formatLocomotionMotionSummary(summary);
    locomotionMotion.append(locomotionMotionTitle, locomotionMotionText);
    wrap.append(locomotionMotion);

    const secondaryMotion = document.createElement('div');
    secondaryMotion.className = 'rig-list';
    const secondaryMotionTitle = document.createElement('strong');
    secondaryMotionTitle.textContent = 'Secondary motion';
    const secondaryMotionText = document.createElement('span');
    secondaryMotionText.textContent = this.formatSecondaryMotionSummary(summary);
    secondaryMotion.append(secondaryMotionTitle, secondaryMotionText);
    wrap.append(secondaryMotion);

    const skinOverlay = document.createElement('div');
    skinOverlay.className = 'rig-list';
    const skinOverlayTitle = document.createElement('strong');
    skinOverlayTitle.textContent = 'Skin weight overlay';
    const skinOverlayText = document.createElement('span');
    skinOverlayText.textContent = this.formatSkinOverlaySummary(summary);
    skinOverlay.append(skinOverlayTitle, skinOverlayText);
    wrap.append(skinOverlay);

    const skin = document.createElement('details');
    skin.className = 'rig-bones';
    const skinTitle = document.createElement('summary');
    skinTitle.textContent = 'Skinning inspector';
    const skinText = document.createElement('pre');
    skinText.textContent = this.formatSkinSummary(summary);
    skin.append(skinTitle, skinText);
    wrap.append(skin);

    const materialDetails = document.createElement('details');
    materialDetails.className = 'rig-bones';
    const materialTitle = document.createElement('summary');
    materialTitle.textContent = 'Material inspector';
    const materialText = document.createElement('pre');
    materialText.textContent = this.formatMaterialSummary(summary);
    materialDetails.append(materialTitle, materialText);
    wrap.append(materialDetails);

    const expressionMap = document.createElement('details');
    expressionMap.className = 'rig-bones';
    const expressionTitle = document.createElement('summary');
    expressionTitle.textContent = 'Expression morph map';
    const expressionText = document.createElement('p');
    expressionText.textContent = this.formatExpressionSummary(summary);
    expressionMap.append(expressionTitle, expressionText);
    wrap.append(expressionMap);

    const clips = document.createElement('div');
    clips.className = 'rig-list';
    const clipTitle = document.createElement('strong');
    clipTitle.textContent = 'Clips';
    const clipText = document.createElement('span');
    clipText.textContent = summary.animationClips?.length
      ? summary.animationClips
          .map((clip) => `${clip.semantic || 'clip'}:${clip.name} (${clip.duration}s / ${clip.tracks} tracks)`)
          .join(', ')
      : 'Procedural rig animation only';
    clips.append(clipTitle, clipText);
    wrap.append(clips);
    wrap.append(this.renderClipWorkbench(summary));

    if (summary.animation?.clipCount) {
      const clipMap = document.createElement('details');
      clipMap.className = 'rig-bones';
      const clipMapTitle = document.createElement('summary');
      clipMapTitle.textContent = 'Clip semantic map';
      const clipMapText = document.createElement('p');
      clipMapText.textContent = Object.entries(summary.animation.mapped || {})
        .map(([key, value]) => `${key}: ${value || '-'}`)
        .join(', ');
      clipMap.append(clipMapTitle, clipMapText);
      wrap.append(clipMap);
    }

    const bones = document.createElement('details');
    bones.className = 'rig-bones';
    const title = document.createElement('summary');
    title.textContent = 'Bone map';
    const list = document.createElement('p');
    list.textContent = this.formatBoneMap(summary);
    bones.append(title, list);
    wrap.append(bones);
    this.nodes.rigSummary.replaceChildren(wrap);
  }

  renderClipWorkbench(summary) {
    const details = document.createElement('details');
    details.className = 'rig-bones';
    details.open = true;
    const title = document.createElement('summary');
    title.textContent = 'Clip workbench';
    details.append(title);
    if (!summary.animationClips?.length) {
      const empty = document.createElement('p');
      empty.textContent = 'No embedded animation clips detected; procedural rig motions are active.';
      details.append(empty);
      return details;
    }
    const controls = document.createElement('div');
    controls.className = 'clip-workbench-actions';
    const auto = document.createElement('button');
    auto.type = 'button';
    auto.textContent = 'Auto idle/walk';
    auto.addEventListener('click', () => {
      this.app.playDefaultAnimationClip?.();
      this.renderRig();
    });
    controls.append(auto);
    details.append(controls);
    const list = document.createElement('div');
    list.className = 'clip-workbench-list';
    summary.animationClips.forEach((clip, index) => {
      const row = document.createElement('div');
      row.className = 'motion-frame-row clip-workbench-row';
      const meta = document.createElement('div');
      meta.className = 'motion-frame-meta';
      const name = document.createElement('span');
      name.textContent = `${clip.semantic || 'clip'} / ${clip.name}`;
      const stats = document.createElement('small');
      const active = summary.animation?.active === clip.name ? 'active / ' : '';
      stats.textContent = `${active}${clip.duration}s / ${clip.tracks} tracks / ${clip.boneTracks} bone / ${clip.morphTracks} morph`;
      meta.append(name, stats);
      const actions = document.createElement('div');
      actions.className = 'motion-frame-actions';
      const preview = document.createElement('button');
      preview.type = 'button';
      preview.textContent = 'Preview';
      preview.addEventListener('click', () => {
        this.app.playAnimationClip?.(index, false);
        this.renderRig();
      });
      const loop = document.createElement('button');
      loop.type = 'button';
      loop.textContent = 'Loop';
      loop.addEventListener('click', () => {
        this.app.playAnimationClip?.(index, true);
        this.renderRig();
      });
      const make = document.createElement('button');
      make.type = 'button';
      make.textContent = 'Make';
      make.disabled = !clip.boneTracks;
      make.title = clip.boneTracks ? 'Bake this embedded clip into editable motion keys' : 'No bone quaternion tracks to bake';
      make.addEventListener('click', () => this.bakeClipToMotion(index));
      actions.append(preview, loop, make);
      row.append(meta, actions);
      list.append(row);
    });
    details.append(list);
    return details;
  }

  bakeClipToMotion(index) {
    const result = this.app.bakeAnimationClipToMotion?.(index, Number(this.readMotionFrameRate()));
    if (!result?.motion?.frames?.length) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, result.motion, { render: false, toast: false });
    this.setMotionEditorTime(0);
    this.renderMotion(true);
    this.selectTab('make');
  }

  renderRigBoneMap(summary) {
    if (!this.nodes.rigBoneMap) return;
    if (document.activeElement?.closest?.('#rig-bone-map')) return;
    const boneNames = summary.boneNames || [];
    const manual = summary.manualBoneMap || {};
    const mapped = summary.mapped || {};
    const sources = summary.mapSources || {};
    const open = Object.keys(manual).length > 0 || summary.missingCoreBones?.length > 0;
    const details = document.createElement('details');
    details.open = open;
    const title = document.createElement('summary');
    title.textContent = `${summary.mappedBoneCount || 0}/${RIG_BONE_KEYS.length} slots mapped, ${Object.keys(manual).length} manual`;
    details.append(title);
    const grid = document.createElement('div');
    grid.className = 'rig-bone-map-grid';
    for (const slot of RIG_BONE_KEYS) {
      const label = document.createElement('label');
      const meta = document.createElement('span');
      const name = document.createElement('strong');
      name.textContent = RIG_BONE_LABELS[slot] || slot;
      const note = document.createElement('small');
      const resolved = mapped[slot] || '-';
      note.textContent = `${sources[slot] || 'missing'} -> ${resolved}`;
      meta.append(name, note);
      const select = document.createElement('select');
      select.dataset.rigBoneSlot = slot;
      const auto = document.createElement('option');
      auto.value = '';
      auto.textContent = `Auto (${resolved})`;
      select.append(auto);
      if (manual[slot] && !boneNames.includes(manual[slot])) {
        const invalid = document.createElement('option');
        invalid.value = manual[slot];
        invalid.textContent = `${manual[slot]} (missing)`;
        select.append(invalid);
      }
      for (const boneName of boneNames) {
        const option = document.createElement('option');
        option.value = boneName;
        option.textContent = boneName;
        select.append(option);
      }
      select.value = manual[slot] || '';
      label.append(meta, select);
      grid.append(label);
    }
    details.append(grid);
    const hint = document.createElement('p');
    hint.className = 'rig-map-hint';
    hint.textContent = boneNames.length
      ? 'Manual overrides are saved with the rig preset and let mixed VRM/FBX/GLB avatars share authored motions.'
      : 'This avatar has no runtime bones, so pseudo-rig root motion is used.';
    details.append(hint);
    this.nodes.rigBoneMap.replaceChildren(details);
  }

  formatSkinSummary(summary) {
    const stats = summary.skinStats || {};
    const lines = [
      `triangles: ${stats.totalTriangles || 0}`,
      `vertices: ${stats.totalVertices || 0}`,
      `skinned vertices: ${stats.skinnedVertices || 0}`,
      `max influences/vertex: ${stats.maxInfluencesPerVertex || 0}`,
      `avg influences/vertex: ${stats.averageInfluencesPerVertex || 0}`,
      `zero-weight vertices: ${stats.zeroInfluenceVertices || 0}`,
      `textures: ${stats.textureCount || 0}${stats.textureSizes?.length ? ` (${stats.textureSizes.join(', ')})` : ''}`
    ];
    if (stats.meshes?.length) {
      lines.push(
        '',
        ...stats.meshes.map(
          (mesh) =>
            `${mesh.type} ${mesh.name}: ${mesh.triangles} tris / ${mesh.vertices} verts / ${mesh.bones} bones / max ${mesh.maxInfluencesPerVertex} weights`
        )
      );
    }
    return lines.join('\n');
  }

  formatSkinOverlaySummary(summary) {
    const overlay = summary.skinWeightOverlay || {};
    if (!overlay.requested) return 'Hidden; enable Show skin weights to inspect vertex influence strength.';
    if (!overlay.visible) return 'No skinned mesh with skinWeight attributes is available for heatmap display.';
    return `${overlay.helperCount} overlay meshes / ${overlay.vertices || 0} vertices / zero ${overlay.zeroWeightVertices || 0} / weak ${overlay.weakWeightVertices || 0} / avg max ${overlay.averageMaxWeight || 0}`;
  }

  formatFootContactSummary(summary) {
    const contact = summary.footContact || {};
    if (!contact.sampled) return 'Waiting for renderable mesh bounds.';
    const state = contact.grounded ? 'grounded' : 'airborne';
    const correction = `${contact.offset >= 0 ? '+' : ''}${Number(contact.offset || 0).toFixed(3)}m`;
    return `${state} / correction ${correction} / mesh minY ${Number(contact.minY || 0).toFixed(3)} / height ${Number(contact.meshHeight || 0).toFixed(2)}m`;
  }

  formatLocomotionMotionSummary(summary) {
    const locomotion = summary.locomotionMotion || {};
    if (!locomotion.enabled) return 'Disabled by avatar settings.';
    const state = locomotion.active ? 'active' : locomotion.template || 'idle';
    const weight = Number(locomotion.weight || 0).toFixed(2);
    const target = Number(locomotion.targetWeight || 0).toFixed(2);
    const speed = Number(locomotion.speed || 0).toFixed(2);
    const forward = Number(locomotion.forward || 0).toFixed(2);
    const strafe = Number(locomotion.strafe || 0).toFixed(2);
    const turn = Number(locomotion.turn || 0).toFixed(2);
    const localTime = Number(locomotion.localTime || 0).toFixed(2);
    return `${state} / template ${locomotion.template || 'idle'} / weight ${weight}->${target} / speed ${speed} / dir ${forward}/${strafe}/${turn} / time ${localTime} / mask ${locomotion.poseMask || 0}`;
  }

  formatSecondaryMotionSummary(summary) {
    const secondary = summary.secondaryMotion || {};
    if (!secondary.available) return 'No mapped runtime bones; pseudo-rig root motion only.';
    if (secondary.skippedByClip) return 'Embedded skeletal clip owns the rig this frame; procedural additive layer is parked.';
    const state = secondary.active ? 'active' : 'idle';
    return `${state} / intensity ${Number(secondary.intensity || 0).toFixed(2)} / forward ${Number(secondary.forward || 0).toFixed(2)} / lateral ${Number(secondary.lateral || 0).toFixed(2)} / yaw ${Number(secondary.yaw || 0).toFixed(2)} / airborne ${Number(secondary.airborne || 0).toFixed(2)}`;
  }

  formatBoneMap(summary) {
    const mapped = Object.entries(summary.mapped || {})
      .map(([key, value]) => `${key}: ${value || '-'}`)
      .join(', ');
    const names = summary.boneNames?.length ? `\n\nAll bones: ${summary.boneNames.join(', ')}` : '';
    return `${mapped || 'No bones mapped; pseudo-rig fallback active.'}${names}`;
  }

  formatExpressionSummary(summary) {
    const expressions = summary.expressions || {};
    const mapped = Object.entries(expressions.mapped || {})
      .filter(([, names]) => names?.length)
      .map(([key, names]) => `${key}: ${names.join(', ')}`)
      .join(' / ');
    const targets = expressions.targetNames?.length ? `\n\nMorph targets: ${expressions.targetNames.join(', ')}` : '';
    return mapped || targets ? `${mapped || 'No expression aliases mapped.'}${targets}` : 'No morph targets detected on this avatar.';
  }

  formatMaterialSummary(summary) {
    const materials = summary.materials || {};
    const types = Object.entries(materials.typeCounts || {})
      .map(([type, count]) => `${type}:${count}`)
      .join(', ');
    const textures = materials.textureSizes?.length ? materials.textureSizes.join(', ') : 'none';
    const warnings = materials.warnings?.length ? `\nwarnings: ${materials.warnings.join(' ')}` : '';
    return [
      `mode: ${materials.modeLabel || materials.mode || 'source'}`,
      `materials: ${materials.materialCount || 0} / meshes: ${materials.meshCount || 0}`,
      `textures: ${materials.textureCount || 0} (${textures})`,
      `transparent: ${materials.transparentCount || 0} / flat: ${materials.flatCount || 0} / unlit: ${materials.unlitCount || 0}`,
      `types: ${types || 'none'}${warnings}`
    ].join('\n');
  }

  readMotionFrameRate() {
    const current = Number(this.nodes?.motionFrameRate?.value);
    if (Number.isFinite(current) && current > 0) return String(clampNumber(Math.round(current), 12, 4, 60));
    return this.readStoredMotionFrameRate();
  }

  readStoredMotionFrameRate() {
    try {
      const stored = Number(localStorage.getItem('256x:motion-frame-rate'));
      if (Number.isFinite(stored) && stored > 0) return String(clampNumber(Math.round(stored), 12, 4, 60));
    } catch {
      // Storage can be unavailable during import checks.
    }
    return '12';
  }

  writeMotionFrameRate() {
    try {
      localStorage.setItem('256x:motion-frame-rate', this.readMotionFrameRate());
    } catch {
      // Storage can be unavailable during import checks.
    }
  }

  motionFrameStep() {
    return 1 / Number(this.readMotionFrameRate());
  }

  applyMotionFrameStep(duration = this.app.getMotionDraft?.()?.duration) {
    const stepText = this.formatFrameTime(this.motionFrameStep());
    const max = Number(duration) || Number(this.nodes.motionDuration.value) || 12;
    this.nodes.motionTime.step = stepText;
    this.nodes.motionTimeline.step = stepText;
    this.nodes.motionTime.max = this.formatFrameTime(max);
    this.nodes.motionTimeline.max = this.formatFrameTime(max);
  }

  setMotionEditorTime(time, options = {}) {
    const motion = this.app.getMotionDraft?.();
    const duration = Number(motion?.duration) || Number(this.nodes.motionDuration.value) || 12;
    const next = clampNumber(Number(time), 0, 0, duration);
    const value = this.formatFrameTime(next);
    this.nodes.motionTime.value = value;
    this.nodes.motionTimeline.value = value;
    this.updateMotionDopesheetCursor(next, duration);
    this.app.refreshMotionPathPreview(next);
    if (options.preview) this.app.previewMotionAt(next);
    if (options.toast) this.toast(options.toast, 'neutral');
    return next;
  }

  stepMotionTime(direction) {
    const current = Number(this.nodes.motionTime.value) || Number(this.nodes.motionTimeline.value) || 0;
    const next = this.setMotionEditorTime(current + this.motionFrameStep() * Math.sign(direction || 1));
    this.toast(`Frame time ${this.formatFrameTime(next)}s`, 'neutral');
  }

  snapTimeToFrameGrid(time) {
    const step = this.motionFrameStep();
    return Math.round((Number(time) || 0) / step) * step;
  }

  snapSelectedMotionFrameToGrid() {
    const motion = this.app.getMotionDraft?.();
    const frame = motion?.frames?.[this.selectedMotionFrameIndex];
    if (!frame) return;
    this.updateSelectedMotionFrameTime(this.snapTimeToFrameGrid(frame.time), 'Key snapped to frame grid');
  }

  shiftSelectedMotionFrame(direction) {
    const motion = this.app.getMotionDraft?.();
    const frame = motion?.frames?.[this.selectedMotionFrameIndex];
    if (!frame) return;
    const target = this.snapTimeToFrameGrid((Number(frame.time) || 0) + this.motionFrameStep() * Math.sign(direction || 1));
    this.updateSelectedMotionFrameTime(target, `Key moved ${direction < 0 ? 'back' : 'forward'} one frame`);
  }

  updateSelectedMotionFrameTime(targetTime, message) {
    const motion = this.app.getMotionDraft?.();
    const frame = motion?.frames?.[this.selectedMotionFrameIndex];
    if (!frame) return;
    const duration = Number(motion.duration) || 12;
    const target = clampNumber(targetTime, 0, 0, duration);
    const occupied = motion.frames.some((candidate, index) => index !== this.selectedMotionFrameIndex && Math.abs((candidate.time || 0) - target) < 0.001);
    if (occupied) {
      this.toast('Frame slot already occupied', 'bad');
      return;
    }
    const nextFrame = JSON.parse(JSON.stringify(frame));
    nextFrame.time = target;
    const nextMotion = this.app.updateMotionFrame(this.selectedMotionFrameIndex, nextFrame);
    this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(nextMotion, target);
    this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, nextMotion, { render: false, toast: false });
    this.setMotionEditorTime(target);
    this.renderMotion(true);
    this.toast(message, 'neutral');
  }

  bakeMotionToGrid() {
    const motion = this.app.bakeMotionToFrameGrid?.(Number(this.readMotionFrameRate()));
    if (!motion?.frames?.length) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false });
    this.setMotionEditorTime(0);
    this.renderMotion(true);
  }

  captureRuntimeMotionFrame() {
    this.updateMotionDraft();
    const result = this.app.captureRuntimeMotionFrame?.(Number(this.nodes.motionTime.value));
    if (!result?.motion?.frames?.length) return;
    this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(result.motion, result.frame.time);
    this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, result.motion, { render: false, toast: false });
    this.renderMotion(true);
  }

  async captureRuntimeMotionTake() {
    this.updateMotionDraft();
    this.nodes.captureRuntimeTake.disabled = true;
    try {
      const result = await this.app.recordRuntimeMotionTake?.({
        duration: Number(this.nodes.motionDuration.value),
        frameRate: Number(this.readMotionFrameRate())
      });
      if (!result?.motion?.frames?.length) return;
      this.selectedMotionFrameIndex = 0;
      this.loadMotionFrameIntoInputs(0, result.motion, { render: false, toast: false });
      this.setMotionEditorTime(0);
      this.renderMotion(true);
    } finally {
      this.nodes.captureRuntimeTake.disabled = false;
    }
  }

  renderMotion(force = false) {
    const motion = this.app.getMotionDraft?.();
    if (!motion || !this.nodes.motionFrames) return;
    const hash = JSON.stringify(motion);
    if (!force && hash === this.lastMotionHash) {
      this.syncMotionHistoryControls();
      this.renderImportedClipShelf(false);
      return;
    }
    this.lastMotionHash = hash;
    if (document.activeElement !== this.nodes.motionName) this.nodes.motionName.value = motion.name || '';
    if (document.activeElement !== this.nodes.motionDuration) this.nodes.motionDuration.value = motion.duration || 2.4;
    if (document.activeElement !== this.nodes.motionFadeIn) {
      this.nodes.motionFadeIn.value = motion.transition?.fadeIn ?? DEFAULT_MOTION_TRANSITION.fadeIn;
    }
    if (document.activeElement !== this.nodes.motionFadeOut) {
      this.nodes.motionFadeOut.value = motion.transition?.fadeOut ?? DEFAULT_MOTION_TRANSITION.fadeOut;
    }
    if (document.activeElement !== this.nodes.motionTime) this.nodes.motionTime.max = motion.duration || 12;
    if (document.activeElement !== this.nodes.motionTimeline) {
      this.nodes.motionTimeline.max = motion.duration || 12;
      this.nodes.motionTimeline.value = Math.min(Number(this.nodes.motionTimeline.value) || 0, motion.duration || 12);
    }
    this.applyMotionFrameStep(motion.duration);
    this.nodes.motionLoop.checked = Boolean(motion.loop);
    this.selectedMotionFrameIndex = Math.max(0, Math.min(this.selectedMotionFrameIndex, motion.frames.length - 1));
    const editFrame = motion.frames[this.selectedMotionFrameIndex] || motion.frames[0];
    if (editFrame && (force || !this.isMotionEditorFieldActive())) this.syncFrameInputs(editFrame, { force });
    this.nodes.motionFrames.replaceChildren(
      ...motion.frames.map((frame, index) => {
        const row = document.createElement('div');
        row.className = 'motion-frame-row';
        row.classList.toggle('is-selected', index === this.selectedMotionFrameIndex);
        row.title = index === this.selectedMotionFrameIndex ? 'Selected keyframe' : 'Load this keyframe into the editor';
        row.addEventListener('click', (event) => {
          if (event.target.closest('button')) return;
          this.loadMotionFrameIntoInputs(index, motion);
        });
        const meta = document.createElement('div');
        meta.className = 'motion-frame-meta';
        const label = document.createElement('span');
        label.textContent = `${index + 1}. ${frame.time.toFixed(2)}s / ${frame.profile} / ${frame.interpolation}`;
        const values = document.createElement('small');
        const eventLabel =
          frame.event?.effect && frame.event.effect !== 'none'
            ? ` fx ${frame.event.effect}`
            : frame.event?.bubble
              ? ' bubble'
              : '';
        values.textContent = `root(${frame.root.x.toFixed(2)}, ${frame.root.y.toFixed(2)}, ${frame.root.z.toFixed(2)}) mask ${
          frame.poseMask?.length || 0
        } head ${(
          frame.pose?.head?.y || 0
        ).toFixed(2)} arm ${((frame.pose?.leftUpperArm?.x || 0) + (frame.pose?.rightUpperArm?.x || 0)).toFixed(2)}${eventLabel}`;
        meta.append(label, values);
        const actions = document.createElement('div');
        actions.className = 'motion-frame-actions';
        const load = document.createElement('button');
        load.type = 'button';
        load.textContent = 'Load';
        load.addEventListener('click', () => this.loadMotionFrameIntoInputs(index, motion));
        const update = document.createElement('button');
        update.type = 'button';
        update.textContent = 'Update';
        update.addEventListener('click', () => {
          this.selectedMotionFrameIndex = index;
          const nextFrame = this.motionFrameFromInputs();
          const nextMotion = this.app.updateMotionFrame(index, nextFrame);
          this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(nextMotion, nextFrame.time);
          this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, nextMotion, { render: false, toast: false });
          this.renderMotion(true);
        });
        const duplicate = document.createElement('button');
        duplicate.type = 'button';
        duplicate.textContent = 'Dupe';
        duplicate.addEventListener('click', () => {
          const result = this.app.duplicateMotionFrame(index);
          this.selectedMotionFrameIndex = result.index ?? index;
          this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, result.motion, { render: false, toast: false });
          this.renderMotion(true);
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.disabled = motion.frames.length <= 1;
        remove.addEventListener('click', () => {
          const nextMotion = this.app.removeMotionFrame(index);
          if (index === this.selectedMotionFrameIndex) {
            this.selectedMotionFrameIndex = Math.min(index, nextMotion.frames.length - 1);
          } else if (index < this.selectedMotionFrameIndex) {
            this.selectedMotionFrameIndex -= 1;
          }
          this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, nextMotion, { render: false, toast: false });
          this.renderMotion(true);
        });
        actions.append(load, update, duplicate, remove);
        row.append(meta, actions);
        return row;
      })
    );
    this.renderMotionDopesheet(motion);
    this.renderMotionBudget(motion);
    this.syncMotionHistoryControls();
    this.app.refreshMotionPathPreview(Number(this.nodes.motionTimeline.value));
    this.renderImportedClipShelf(force);
    this.renderMotionLibrary(force);
  }

  syncMotionHistoryControls() {
    const history = this.app.getMotionHistoryState?.() || {};
    if (this.nodes.undoMotion) {
      this.nodes.undoMotion.disabled = !history.canUndo;
      this.nodes.undoMotion.title = history.canUndo ? `Undo ${history.undo} stored edit${history.undo === 1 ? '' : 's'}` : 'Nothing to undo';
    }
    if (this.nodes.redoMotion) {
      this.nodes.redoMotion.disabled = !history.canRedo;
      this.nodes.redoMotion.title = history.canRedo ? `Redo ${history.redo} stored edit${history.redo === 1 ? '' : 's'}` : 'Nothing to redo';
    }
  }

  restoreMotionFromHistory(direction) {
    const currentTime = Number(this.nodes.motionTime.value) || Number(this.nodes.motionTimeline.value) || 0;
    const motion = direction === 'redo' ? this.app.redoMotionDraft?.() : this.app.undoMotionDraft?.();
    if (!motion?.frames?.length) return;
    const time = Math.min(currentTime, Number(motion.duration) || currentTime);
    this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(motion, time);
    this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, motion, { render: false, toast: false });
    this.setMotionEditorTime(motion.frames[this.selectedMotionFrameIndex]?.time ?? time);
    this.renderMotion(true);
  }

  renderMotionDopesheet(motion) {
    if (!this.nodes.motionDopesheet) return;
    const duration = Math.max(0.001, Number(motion.duration) || 1);
    const track = document.createElement('div');
    track.className = 'motion-dopesheet-track';
    const cursor = document.createElement('span');
    cursor.className = 'motion-dopesheet-cursor';
    track.append(cursor);

    motion.frames.forEach((frame, index) => {
      const button = document.createElement('button');
      const maskCount = frame.poseMask?.length || 0;
      const hasEvent = Boolean((frame.event?.effect && frame.event.effect !== 'none') || frame.event?.bubble);
      const percent = Math.max(0, Math.min(100, ((Number(frame.time) || 0) / duration) * 100));
      button.type = 'button';
      button.className = 'motion-dopesheet-key';
      button.classList.toggle('is-selected', index === this.selectedMotionFrameIndex);
      button.classList.toggle('has-event', hasEvent);
      button.classList.toggle('has-mask', maskCount > 0);
      button.style.left = `${Math.max(3.5, Math.min(96.5, percent))}%`;
      button.style.setProperty('--mask-density', String(Math.max(0.22, Math.min(1, maskCount / POSE_CONTROL_DEFS.length))));
      button.title = `Key ${index + 1}: ${frame.time.toFixed(2)}s / ${frame.interpolation} / ${maskCount} bones${
        hasEvent ? ' / event' : ''
      }`;
      const label = document.createElement('span');
      label.textContent = String(index + 1);
      button.append(label);
      button.addEventListener('click', () => this.loadMotionFrameIntoInputs(index, motion));
      track.append(button);
    });

    const meta = document.createElement('div');
    meta.className = 'motion-dopesheet-meta';
    meta.setAttribute('aria-label', `0.00 seconds, ${motion.frames.length} keys, ${duration.toFixed(2)} seconds duration`);
    const start = document.createElement('span');
    start.textContent = '0.00s';
    const summary = document.createElement('strong');
    summary.textContent = `${motion.frames.length} keys`;
    const end = document.createElement('span');
    end.textContent = `${duration.toFixed(2)}s`;
    meta.append(start, summary, end);
    this.nodes.motionDopesheet.replaceChildren(track, meta);
    this.updateMotionDopesheetCursor(Number(this.nodes.motionTimeline.value), duration);
  }

  updateMotionDopesheetCursor(time = 0, duration = 1) {
    const cursor = this.nodes.motionDopesheet?.querySelector('.motion-dopesheet-cursor');
    if (!cursor) return;
    const safeDuration = Math.max(0.001, Number(duration) || 1);
    const percent = Math.max(0, Math.min(100, ((Number(time) || 0) / safeDuration) * 100));
    cursor.style.left = `${percent}%`;
  }

  renderMotionBudget(motion) {
    if (!this.nodes.motionBudget) return;
    const budget = analyzeMotionBudget(motion);
    const grid = document.createElement('div');
    grid.className = 'debug-grid motion-budget-grid';
    const cells = [
      ['Frames', `${budget.frameCount}/${budget.frameLimit}`, `${budget.frameDensity}/s`],
      ['Pose channels', `${budget.activePoseChannels}/${budget.totalPoseChannels}`, `${Math.round(budget.activePoseRatio * 100)}% active`],
      ['Events', String(budget.eventCount), budget.eventEffects.length ? budget.eventEffects.join(', ') : 'no markers'],
      ['Fade', `${budget.transition.fadeIn}s / ${budget.transition.fadeOut}s`, 'in / out envelope'],
      ['Motion JSON', this.formatBytes(budget.motionBytes), 'draft payload'],
      ['P2P action', this.formatBytes(budget.actionBytes), `${Math.round(budget.networkUsage * 100)}% of limit`]
    ];
    cells.forEach(([label, value, note]) => {
      const cell = document.createElement('div');
      const labelNode = document.createElement('span');
      labelNode.textContent = label;
      const valueNode = document.createElement('strong');
      valueNode.textContent = value;
      const noteNode = document.createElement('span');
      noteNode.textContent = note;
      cell.append(labelNode, valueNode, noteNode);
      grid.append(cell);
    });

    const keyed = document.createElement('p');
    keyed.className = 'motion-budget-note';
    keyed.textContent = budget.keyedBones.length
      ? `Keyed bones: ${budget.keyedBones.join(', ')} / Curves: ${budget.interpolationModes.join(', ')}`
      : `No keyed bones yet; root motion will still play on static models. Curves: ${budget.interpolationModes.join(', ')}`;

    const warnings = budget.warnings.map((warning) => {
      const item = document.createElement('p');
      item.className = 'motion-budget-warning';
      item.textContent = warning;
      return item;
    });
    this.nodes.motionBudget.replaceChildren(grid, keyed, ...warnings);
  }

  isMotionEditorFieldActive() {
    const active = document.activeElement;
    return Boolean(active?.closest?.('[data-panel="make"]') && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName));
  }

  loadMotionFrameIntoInputs(index, motion = this.app.getMotionDraft?.(), options = {}) {
    const frame = motion?.frames?.[index];
    if (!frame) return;
    this.selectedMotionFrameIndex = Math.max(0, Math.min(index, motion.frames.length - 1));
    this.syncFrameInputs(frame, { force: true });
    if (options.toast !== false) this.toast(`Key ${this.selectedMotionFrameIndex + 1} loaded`, 'neutral');
    if (options.render !== false) this.renderMotion(true);
  }

  syncFrameInputs(frame, options = {}) {
    const set = (input, value) => {
      if (!input) return;
      if (!options.force && document.activeElement === input) return;
      input.value = this.formatMotionNumber(value);
    };
    if (this.nodes.motionTime && (options.force || document.activeElement !== this.nodes.motionTime)) {
      this.nodes.motionTime.value = this.formatFrameTime(frame.time);
    }
    if (this.nodes.motionTimeline && (options.force || document.activeElement !== this.nodes.motionTimeline)) {
      this.nodes.motionTimeline.value = this.formatFrameTime(frame.time);
    }
    if (this.nodes.motionInterpolation) this.nodes.motionInterpolation.value = frame.interpolation || 'smooth';
    if (this.nodes.motionEventEffect) this.nodes.motionEventEffect.value = frame.event?.effect || 'none';
    if (this.nodes.motionEventBubble && (options.force || document.activeElement !== this.nodes.motionEventBubble)) {
      this.nodes.motionEventBubble.value = frame.event?.bubble || '';
    }
    set(this.nodes.motionRootX, frame.root?.x);
    set(this.nodes.motionRootY, frame.root?.y);
    set(this.nodes.motionRootZ, frame.root?.z);
    set(this.nodes.motionRotX, frame.root?.rotX);
    set(this.nodes.motionRotY, frame.root?.rotY);
    set(this.nodes.motionRotZ, frame.root?.rotZ);
    set(this.nodes.motionScale, frame.root?.scale ?? 1);
    if (this.nodes.rigProfile && frame.profile) this.nodes.rigProfile.value = frame.profile;
    this.syncPoseInputs(frame.pose, frame.poseMask, options);
    const tuning = frame.tuning || {};
    set(this.nodes.armDrop, tuning.armDrop);
    set(this.nodes.armX, tuning.armX);
    set(this.nodes.armY, tuning.armY);
    set(this.nodes.armZ, tuning.armZ);
    set(this.nodes.walkSwing, tuning.walkSwing);
    set(this.nodes.walkStride, tuning.walkStride);
    set(this.nodes.kneeLift, tuning.kneeLift);
    set(this.nodes.footRoll, tuning.footRoll);
    set(this.nodes.hipBounce, tuning.hipBounce);
    set(this.nodes.bodyLean, tuning.bodyLean);
    set(this.nodes.idleAmount, tuning.idle);
  }

  renderActionMacros(force = false) {
    const library = this.app.listActionMacros?.() || [];
    const hash = library.map((macro) => `${macro.id}:${macro.name}:${macro.savedAt}:${macro.worldTargetId}:${macro.worldAction}`).join('|');
    if (!force && hash === this.lastActionLibraryHash) return;
    this.lastActionLibraryHash = hash;
    if (!this.nodes.actionLibrary) return;
    if (document.activeElement !== this.nodes.actionHeldItem) {
      this.nodes.actionHeldItem.value = this.store.get().localPlayer?.heldItemId || 'none';
    }
    if (!library.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = 'Saved action macros appear here.';
      this.nodes.actionLibrary.replaceChildren(empty);
      return;
    }
    this.nodes.actionLibrary.replaceChildren(
      ...library.map((macro) => {
        const row = document.createElement('div');
        row.className = 'motion-library-row has-action-actions';
        const meta = document.createElement('span');
        const world = macro.worldTargetId && macro.worldTargetId !== 'none' ? ` / ${macro.worldTargetId}:${macro.worldAction}` : '';
        meta.textContent = `${macro.name} / ${macro.effect} / ${macro.heldItemId}${world}`;
        const run = document.createElement('button');
        run.type = 'button';
        run.textContent = 'Run';
        run.addEventListener('click', () => this.app.runSavedActionMacro(macro.id));
        const load = document.createElement('button');
        load.type = 'button';
        load.textContent = 'Load';
        load.addEventListener('click', () => this.loadActionMacroIntoInputs(macro));
        const copy = document.createElement('button');
        copy.type = 'button';
        copy.textContent = 'Copy';
        copy.addEventListener('click', () => this.copyActionJson(macro));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.addEventListener('click', () => {
          this.app.deleteActionMacro(macro.id);
          this.renderActionMacros(true);
        });
        row.append(meta, run, load, copy, remove);
        return row;
      })
    );
  }

  renderMotionLibrary(force = false) {
    const library = this.app.listMotionLibrary?.() || [];
    const hash = library.map((motion) => `${motion.id}:${motion.name}:${motion.savedAt}`).join('|');
    if (!force && hash === this.lastMotionLibraryHash) return;
    this.lastMotionLibraryHash = hash;
    if (!library.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = 'Saved motions appear here.';
      this.nodes.motionLibrary.replaceChildren(empty);
      return;
    }
    this.nodes.motionLibrary.replaceChildren(
      ...library.map((motion) => {
        const row = document.createElement('div');
        row.className = 'motion-library-row has-motion-actions';
        const meta = document.createElement('span');
        meta.textContent = `${motion.name} / ${motion.frames.length} frames / ${motion.duration}s`;
        const play = document.createElement('button');
        play.type = 'button';
        play.textContent = 'Play';
        play.addEventListener('click', () => this.app.playMotionFromLibrary?.(motion.id));
        const macro = document.createElement('button');
        macro.type = 'button';
        macro.textContent = 'Macro';
        macro.addEventListener('click', () => this.prepareActionMacroFromMotion(motion.id));
        const load = document.createElement('button');
        load.type = 'button';
        load.textContent = 'Load';
        load.addEventListener('click', () => {
          this.app.loadMotionFromLibrary(motion.id);
          this.renderMotion(true);
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.addEventListener('click', () => {
          this.app.deleteMotionFromLibrary(motion.id);
          this.renderMotion(true);
        });
        row.append(meta, play, macro, load, remove);
        return row;
      })
    );
  }

  prepareActionMacroFromMotion(id) {
    const motion = this.app.loadMotionFromLibrary?.(id);
    if (!motion) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false });
    this.nodes.actionName.value = motion.name || 'Action macro';
    this.nodes.actionEffect.value = 'motion';
    this.nodes.actionHeldItem.value = this.store.get().localPlayer?.heldItemId || 'none';
    this.renderMotion(true);
    this.renderActionMacros(true);
    this.toast('Motion ready for macro', 'good');
  }

  prepareActionMacroFromImportedClip(id) {
    const result = this.app.loadImportedAnimationMotion?.(id);
    const motion = result?.motion;
    if (!motion) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false });
    this.nodes.actionName.value = motion.name || 'Imported clip action';
    this.nodes.actionEffect.value = 'motion';
    this.nodes.actionHeldItem.value = this.store.get().localPlayer?.heldItemId || 'none';
    this.renderMotion(true);
    this.renderActionMacros(true);
    this.toast('Imported clip ready for macro', 'good');
  }

  renderImportedClipShelf(force = false) {
    if (!this.nodes.motionAssetClips) return;
    const clips = this.app.listImportedAnimationMotions?.() || [];
    const hash = clips
      .map((entry) => `${entry.id}:${entry.motion?.name}:${entry.importedAt}:${entry.budget?.actionBytes}`)
      .join('|');
    if (!force && hash === this.lastImportedClipHash) return;
    this.lastImportedClipHash = hash;
    if (!clips.length) {
      const empty = document.createElement('p');
      empty.className = 'empty-note';
      empty.textContent = 'Imported animation clips appear here for this session.';
      this.nodes.motionAssetClips.replaceChildren(empty);
      return;
    }
    this.nodes.motionAssetClips.replaceChildren(
      ...clips.map((entry) => {
        const motion = entry.motion || {};
        const row = document.createElement('div');
        row.className = 'motion-library-row has-motion-actions';
        const meta = document.createElement('span');
        const p2p = Math.round((entry.budget?.networkUsage || 0) * 100);
        meta.textContent = `${motion.name || entry.clipName} / ${motion.frames?.length || 0} keys / ${p2p}% P2P / ${entry.sourceName}`;
        meta.title = `${entry.clipName} (${entry.clipIndex + 1}/${entry.clipCount}) from ${entry.sourceName}`;
        const play = document.createElement('button');
        play.type = 'button';
        play.textContent = 'Play';
        play.addEventListener('click', () => this.app.playImportedAnimationMotion?.(entry.id));
        const macro = document.createElement('button');
        macro.type = 'button';
        macro.textContent = 'Macro';
        macro.addEventListener('click', () => this.prepareActionMacroFromImportedClip(entry.id));
        const load = document.createElement('button');
        load.type = 'button';
        load.textContent = 'Load';
        load.addEventListener('click', () => {
          const result = this.app.loadImportedAnimationMotion?.(entry.id);
          if (result?.motion) {
            this.selectedMotionFrameIndex = 0;
            this.loadMotionFrameIntoInputs(0, result.motion, { render: false, toast: false, force: true });
            this.renderMotion(true);
          }
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.addEventListener('click', () => {
          this.app.deleteImportedAnimationMotion?.(entry.id);
          this.renderImportedClipShelf(true);
        });
        row.append(meta, play, macro, load, remove);
        return row;
      })
    );
  }

  loadActionMacroIntoInputs(macro) {
    if (!macro) return;
    this.nodes.actionName.value = macro.name || 'Action macro';
    this.nodes.actionBubble.value = macro.bubble || '';
    this.nodes.actionEffect.value = macro.effect || 'motion';
    this.nodes.actionHeldItem.value = macro.heldItemId || this.store.get().localPlayer?.heldItemId || 'none';
    this.nodes.actionWorldTarget.value = macro.worldTargetId || 'none';
    this.nodes.actionWorldAction.value = macro.worldAction || 'none';
    if (macro.motion) {
      const motion = this.app.importMotionDraft?.(JSON.stringify(macro.motion));
      this.selectedMotionFrameIndex = 0;
      this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false });
      this.renderMotion(true);
    }
    this.toast('Action macro loaded into editor', 'good');
  }

  formatBytes(bytes) {
    if (!Number.isFinite(bytes)) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  syncPoseInputs(pose, poseMask = [], options = {}) {
    this.setPoseInputs(pose, options);
    this.setPoseMaskInputs(poseMask, options);
  }

  collectPoseInputs() {
    const map = new Map();
    this.root.querySelectorAll('[data-pose-control]').forEach((input) => {
      const [bone, axis] = input.dataset.poseControl.split(':');
      if (!map.has(bone)) map.set(bone, {});
      map.get(bone)[axis] = input;
    });
    return map;
  }

  collectPoseMaskInputs() {
    const map = new Map();
    this.root.querySelectorAll('[data-pose-mask]').forEach((input) => {
      map.set(input.dataset.poseMask, input);
    });
    return map;
  }

  emptyPose() {
    return Object.fromEntries(POSE_CONTROL_DEFS.map((def) => [def.key, { x: 0, y: 0, z: 0 }]));
  }

  poseFromInputs() {
    const pose = this.emptyPose();
    for (const def of POSE_CONTROL_DEFS) {
      const controls = this.poseInputs.get(def.key) || {};
      for (const axis of def.axes) {
        pose[def.key][axis] = Number(controls[axis]?.value) || 0;
      }
    }
    return pose;
  }

  poseMaskFromInputs(pose = this.poseFromInputs()) {
    return [...new Set([...this.checkedPoseMaskKeys(), ...this.activePoseKeys(pose)])];
  }

  checkedPoseMaskKeys() {
    return POSE_CONTROL_DEFS.filter((def) => this.poseMaskInputs?.get(def.key)?.checked).map((def) => def.key);
  }

  activePoseKeys(pose = {}) {
    return POSE_CONTROL_DEFS.filter((def) => {
      const rotation = pose?.[def.key] || {};
      return def.axes.some((axis) => Math.abs(Number(rotation[axis]) || 0) > 0.001);
    }).map((def) => def.key);
  }

  setPoseInputs(pose = {}, options = {}) {
    for (const def of POSE_CONTROL_DEFS) {
      const controls = this.poseInputs.get(def.key) || {};
      for (const axis of def.axes) {
        const input = controls[axis];
        if (!input) continue;
        if (!options.force && document.activeElement === input) continue;
        input.value = this.formatMotionNumber(pose?.[def.key]?.[axis] ?? 0);
      }
    }
  }

  setPoseMaskInputs(mask = [], options = {}) {
    const keys = new Set(Array.isArray(mask) ? mask : []);
    for (const def of POSE_CONTROL_DEFS) {
      const input = this.poseMaskInputs?.get(def.key);
      if (!input) continue;
      if (!options.force && document.activeElement === input) continue;
      input.checked = keys.has(def.key);
    }
  }

  mirrorMotionPose() {
    const pose = this.poseFromInputs();
    const mirror = (rotation = {}) => ({
      x: Number(rotation.x) || 0,
      y: -(Number(rotation.y) || 0),
      z: -(Number(rotation.z) || 0)
    });
    const mirrored = this.emptyPose();
    mirrored.hips = mirror(pose.hips);
    mirrored.spine = mirror(pose.spine);
    mirrored.head = mirror(pose.head);
    for (const [left, right] of MIRROR_POSE_PAIRS) {
      mirrored[left] = mirror(pose[right]);
      mirrored[right] = mirror(pose[left]);
    }
    this.setPoseInputs(mirrored, { force: true });
    this.setPoseMaskInputs(this.activePoseKeys(mirrored), { force: true });
    this.toast('Pose mirrored', 'neutral');
  }

  resetMotionPose() {
    this.setPoseInputs(this.emptyPose(), { force: true });
    this.setPoseMaskInputs([], { force: true });
    this.toast('Pose reset', 'neutral');
  }

  applyHeldItemPose() {
    const heldItemId = this.nodes.actionHeldItem.value || this.nodes.heldItem.value || 'none';
    const preset = getHeldItemPosePreset(heldItemId);
    if (!preset) {
      this.toast(heldItemId === 'none' ? 'Choose a held item first' : 'No item pose preset for this item', 'bad');
      return null;
    }

    this.syncHeldItemActionFields(preset, { fillOnly: true });
    if (this.nodes.motionEventEffect) this.nodes.motionEventEffect.value = preset.effect || 'none';
    if (this.nodes.motionEventBubble && !this.nodes.motionEventBubble.value.trim()) this.nodes.motionEventBubble.value = preset.bubble || '';
    this.applyRootPatch(preset.root);

    const basePose = this.mergePosePatch(this.poseFromInputs(), preset.pose);
    let pose = basePose;
    let poseMask = [...(preset.poseMask || [])];
    if (preset.ik) {
      this.setIKControls(preset.ik);
      const result = solveIKPose({ pose: basePose, ...preset.ik });
      pose = result.pose;
      poseMask = [...poseMask, ...(result.poseMask || [])];
    }

    const activeMask = [...new Set([...this.checkedPoseMaskKeys(), ...poseMask, ...this.activePoseKeys(pose)])];
    this.setPoseInputs(pose, { force: true });
    this.setPoseMaskInputs(activeMask, { force: true });
    this.previewIKTarget();

    const frame = this.motionFrameFromInputs();
    const motion = this.app.updateMotionFrame(this.selectedMotionFrameIndex, frame);
    this.selectedMotionFrameIndex = this.findNearestMotionFrameIndex(motion, frame.time);
    this.loadMotionFrameIntoInputs(this.selectedMotionFrameIndex, motion, { render: false, toast: false, force: true });
    this.renderMotion(true);
    this.renderActionMacros(true);
    this.toast(`${preset.label} keyed`, 'good');
    return preset;
  }

  applyHeldItemActionClip() {
    const heldItemId = this.nodes.actionHeldItem.value || this.nodes.heldItem.value || 'none';
    const preset = getHeldItemPosePreset(heldItemId);
    const motion = createHeldItemActionMotion(heldItemId);
    if (!preset || !motion) {
      this.toast(heldItemId === 'none' ? 'Choose a held item first' : 'No item action clip for this item', 'bad');
      return null;
    }

    this.syncHeldItemActionFields(preset, { fillOnly: false });
    const loaded = this.app.importMotionDraft?.(JSON.stringify(motion));
    if (!loaded?.frames?.length) return null;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, loaded, { render: false, toast: false, force: true });
    this.setMotionEditorTime(0);
    this.setIKControls(preset.ik);
    this.previewIKTarget();
    this.renderMotion(true);
    this.renderActionMacros(true);
    this.toast(`${motion.name} loaded`, 'good');
    return loaded;
  }

  syncHeldItemActionFields(preset, { fillOnly = true } = {}) {
    if (!preset) return;
    this.nodes.actionHeldItem.value = preset.heldItemId;
    if (this.nodes.heldItem) this.nodes.heldItem.value = preset.heldItemId;
    if (this.store.get().localPlayer?.heldItemId !== preset.heldItemId) this.app.setHeldItem(preset.heldItemId);
    if (!fillOnly || !this.nodes.actionName.value.trim()) this.nodes.actionName.value = preset.actionName || preset.label;
    if (!fillOnly || !this.nodes.actionBubble.value.trim()) this.nodes.actionBubble.value = preset.bubble || '';
    this.nodes.actionEffect.value = preset.effect || 'motion';
  }

  applyRootPatch(root = {}) {
    const set = (node, value) => {
      if (!node || value === undefined) return;
      node.value = this.formatMotionNumber(value);
    };
    set(this.nodes.motionRootX, root.x);
    set(this.nodes.motionRootY, root.y);
    set(this.nodes.motionRootZ, root.z);
    set(this.nodes.motionRotX, root.rotX);
    set(this.nodes.motionRotY, root.rotY);
    set(this.nodes.motionRotZ, root.rotZ);
    set(this.nodes.motionScale, root.scale);
  }

  mergePosePatch(basePose = {}, patchPose = {}) {
    const pose = this.emptyPose();
    for (const def of POSE_CONTROL_DEFS) {
      pose[def.key] = {
        x: Number(basePose?.[def.key]?.x) || 0,
        y: Number(basePose?.[def.key]?.y) || 0,
        z: Number(basePose?.[def.key]?.z) || 0
      };
      if (!patchPose?.[def.key]) continue;
      for (const axis of def.axes) {
        if (patchPose[def.key][axis] !== undefined) pose[def.key][axis] = Number(patchPose[def.key][axis]) || 0;
      }
    }
    return pose;
  }

  setIKControls(ik = {}) {
    if (ik.limb) this.nodes.ikLimb.value = ik.limb;
    if (ik.reach !== undefined) this.nodes.ikReach.value = this.formatMotionNumber(ik.reach);
    if (ik.height !== undefined) this.nodes.ikHeight.value = this.formatMotionNumber(ik.height);
    if (ik.side !== undefined) this.nodes.ikSide.value = this.formatMotionNumber(ik.side);
    if (ik.bend !== undefined) this.nodes.ikBend.value = this.formatMotionNumber(ik.bend);
  }

  applyIKPose(presetId = '') {
    const preset = IK_POSE_PRESETS.find((item) => item.id === presetId);
    if (preset) this.setIKControls(preset);
    const result = solveIKPose({
      pose: this.poseFromInputs(),
      limb: this.nodes.ikLimb.value,
      reach: Number(this.nodes.ikReach.value),
      height: Number(this.nodes.ikHeight.value),
      side: Number(this.nodes.ikSide.value),
      bend: Number(this.nodes.ikBend.value)
    });
    this.setPoseInputs(result.pose, { force: true });
    this.setPoseMaskInputs([...new Set([...this.checkedPoseMaskKeys(), ...(result.poseMask || [])])], { force: true });
    this.previewIKTarget();
    this.toast(preset ? `IK preset: ${preset.label}` : `IK applied: ${result.label}`, 'neutral');
  }

  previewIKTarget() {
    this.app.setIKTargetPreview?.({
      limb: this.nodes.ikLimb.value,
      reach: Number(this.nodes.ikReach.value),
      height: Number(this.nodes.ikHeight.value),
      side: Number(this.nodes.ikSide.value),
      bend: Number(this.nodes.ikBend.value)
    });
  }

  poseFromPreset(preset) {
    if (preset.pose) return preset.pose;
    return {
      ...this.emptyPose(),
      head: { x: 0, y: preset.controls?.headY || 0, z: 0 },
      spine: { x: 0, y: 0, z: preset.controls?.spineZ || 0 },
      leftUpperArm: { x: preset.controls?.leftArmX || 0, y: 0, z: 0 },
      rightUpperArm: { x: preset.controls?.rightArmX || 0, y: 0, z: 0 },
      leftUpperLeg: { x: preset.controls?.leftLegX || 0, y: 0, z: 0 },
      rightUpperLeg: { x: preset.controls?.rightLegX || 0, y: 0, z: 0 }
    };
  }

  findNearestMotionFrameIndex(motion, time) {
    if (!motion?.frames?.length) return 0;
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    motion.frames.forEach((frame, index) => {
      const distance = Math.abs(frame.time - time);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });
    return bestIndex;
  }

  formatMotionNumber(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0';
    return number.toFixed(2).replace(/\.?0+$/, '');
  }

  formatFrameTime(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '0';
    return number.toFixed(3).replace(/\.?0+$/, '');
  }

  applyPosePreset(id) {
    const preset = POSE_PRESETS.find((item) => item.id === id);
    if (!preset) return;
    const set = (input, value) => {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    set(this.nodes.motionRootX, preset.root.x);
    set(this.nodes.motionRootY, preset.root.y);
    set(this.nodes.motionRootZ, preset.root.z);
    set(this.nodes.motionRotX, preset.root.rotX);
    set(this.nodes.motionRotY, preset.root.rotY);
    set(this.nodes.motionRotZ, preset.root.rotZ);
    set(this.nodes.motionScale, preset.root.scale);
    const pose = this.poseFromPreset(preset);
    this.setPoseInputs(pose, { force: true });
    this.setPoseMaskInputs(this.activePoseKeys(pose), { force: true });
    this.toast(`Pose preset: ${preset.label}`, 'neutral');
  }

  loadMotionTemplate(id) {
    const motion = this.app.loadBuiltInMotionDraft?.(id);
    if (!motion) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false });
    this.renderMotion(true);
  }

  loadLocomotionTemplate(id) {
    const motion = this.app.loadLocomotionMotionDraft?.(id);
    if (!motion) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false });
    this.setMotionEditorTime(0);
    this.renderMotion(true);
  }

  applyMotionPolish() {
    this.updateMotionDraft();
    const motion = this.app.polishMotionDraft?.(this.nodes.motionPolishPreset.value);
    if (!motion?.frames?.length) return;
    this.selectedMotionFrameIndex = 0;
    this.loadMotionFrameIntoInputs(0, motion, { render: false, toast: false, force: true });
    this.setMotionEditorTime(0);
    this.renderMotion(true);
  }

  updateMotionDraft() {
    this.app.updateMotionDraft?.({
      name: this.nodes.motionName.value,
      duration: Number(this.nodes.motionDuration.value),
      loop: this.nodes.motionLoop.checked,
      transition: {
        fadeIn: Number(this.nodes.motionFadeIn.value),
        fadeOut: Number(this.nodes.motionFadeOut.value)
      }
    });
  }

  motionFrameFromInputs() {
    this.updateMotionDraft();
    const rig = this.app.getRigSummary?.();
    const pose = this.poseFromInputs();
    return {
      time: Number(this.nodes.motionTime.value),
      profile: rig?.profile || 'relaxed',
      interpolation: this.nodes.motionInterpolation?.value || 'smooth',
      event: {
        effect: this.nodes.motionEventEffect?.value || 'none',
        bubble: this.nodes.motionEventBubble?.value || ''
      },
      root: {
        x: Number(this.nodes.motionRootX.value),
        y: Number(this.nodes.motionRootY.value),
        z: Number(this.nodes.motionRootZ.value),
        rotX: Number(this.nodes.motionRotX.value),
        rotY: Number(this.nodes.motionRotY.value),
        rotZ: Number(this.nodes.motionRotZ.value),
        scale: Number(this.nodes.motionScale.value)
      },
      pose,
      poseMask: this.poseMaskFromInputs(pose),
      tuning: {
        armDrop: Number(this.nodes.armDrop.value),
        armX: Number(this.nodes.armX.value),
        armY: Number(this.nodes.armY.value),
        armZ: Number(this.nodes.armZ.value),
        walkSwing: Number(this.nodes.walkSwing.value),
        walkStride: Number(this.nodes.walkStride.value),
        kneeLift: Number(this.nodes.kneeLift.value),
        footRoll: Number(this.nodes.footRoll.value),
        hipBounce: Number(this.nodes.hipBounce.value),
        bodyLean: Number(this.nodes.bodyLean.value),
        idle: Number(this.nodes.idleAmount.value)
      }
    };
  }

  actionMacroFromInputs() {
    return {
      name: this.nodes.actionName.value || this.nodes.motionName.value || 'Action macro',
      bubble: this.nodes.actionBubble.value,
      effect: this.nodes.actionEffect.value,
      heldItemId: this.nodes.actionHeldItem.value,
      worldTargetId: this.nodes.actionWorldTarget.value,
      worldAction: this.nodes.actionWorldAction.value,
      emoteId: 'motion'
    };
  }

  async copySignal() {
    const text = this.nodes.localSignal.value;
    if (!text) return;
    await this.copyText(text, 'Signal copied');
  }

  async copyRigPreset() {
    const text = this.app.exportRigPreset?.();
    if (!text) return;
    await this.copyText(text, 'Rig JSON copied');
  }

  async copyMotionJson() {
    const text = this.app.exportMotionDraft?.();
    if (!text) return;
    await this.copyText(text, 'Motion JSON copied');
  }

  async copyActionJson(macro = null) {
    const text = macro ? this.app.exportActionMacro?.(macro) : this.app.exportActionMacroDraft?.(this.actionMacroFromInputs());
    if (!text) return;
    if (this.nodes.actionJsonInput) this.nodes.actionJsonInput.value = text;
    await this.copyText(text, 'Action JSON copied');
  }

  async copyText(text, successMessage) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard API unavailable');
      await navigator.clipboard.writeText(text);
      this.toast(successMessage, 'good');
      return true;
    } catch {
      if (this.fallbackCopyText(text)) {
        this.toast(successMessage, 'good');
        return true;
      }
      this.toast('Copy blocked by browser permissions', 'bad');
      return false;
    }
  }

  fallbackCopyText(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    area.style.top = '0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand?.('copy') === true;
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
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

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
