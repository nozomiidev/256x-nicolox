const DEFAULT_EXPRESSION_ALIASES = {
  blink: [
    'blink',
    'blinkboth',
    'blink_both',
    'eyeclose',
    'eye_close',
    'eyesclosed',
    'closeeye',
    'close_eyes',
    'fcl_eye_close',
    'fcl_eye_blink',
    'fcl_eyes_close',
    'mabataki',
    'mabuta',
    'winkboth',
    'vrc.blink',
    '\u307e\u3070\u305f\u304d',
    '\u77ac\u304d'
  ],
  blinkLeft: [
    'blinkleft',
    'blink_l',
    'leftblink',
    'eyecloseleft',
    'eye_close_l',
    'fcl_eye_close_l',
    'winkleft',
    'wink_l',
    '\u5de6\u307e\u3070\u305f\u304d',
    '\u5de6\u76ee\u9589\u3058'
  ],
  blinkRight: [
    'blinkright',
    'blink_r',
    'rightblink',
    'eyecloseright',
    'eye_close_r',
    'fcl_eye_close_r',
    'winkright',
    'wink_r',
    '\u53f3\u307e\u3070\u305f\u304d',
    '\u53f3\u76ee\u9589\u3058'
  ],
  joy: [
    'joy',
    'happy',
    'smile',
    'smiling',
    'fun',
    'laugh',
    'laughing',
    'fcl_all_joy',
    'fcl_mouth_smile',
    'egao',
    'nikori',
    '\u306b\u3053\u308a',
    '\u7b11',
    '\u559c',
    '\u5b09\u3057\u3044'
  ],
  surprise: [
    'surprise',
    'surprised',
    'shock',
    'astonished',
    'fcl_all_surprised',
    'bikkuri',
    '\u3073\u3063\u304f\u308a',
    '\u9a5a'
  ],
  angry: ['angry', 'anger', 'mad', 'fcl_all_angry', 'ikari', '\u6012'],
  sorrow: ['sorrow', 'sad', 'sadness', 'fcl_all_sorrow', 'kanashii', '\u60b2'],
  mouthA: ['aa', 'a', 'moutha', 'mouth_a', 'v_aa', 'viseme_aa', 'mtha', 'fclmtha', 'fcl_mth_a', '\u3042', '\u30a2'],
  mouthO: ['oh', 'o', 'moutho', 'mouth_o', 'v_oh', 'viseme_oh', 'mtho', 'fclmtho', 'fcl_mth_o', '\u304a', '\u30aa']
};

const EMOTE_EXPRESSIONS = {
  wave: { joy: 0.42 },
  clap: { joy: 0.6 },
  dance: { joy: 0.72 },
  jump: { surprise: 0.62, joy: 0.22 },
  sit: { joy: 0.24 },
  point: { angry: 0.14 },
  motion: { joy: 0.34 }
};

export class ExpressionController {
  constructor(root, config = {}) {
    this.root = root;
    this.config = config || {};
    this.meshes = collectMorphMeshes(root);
    this.aliases = mergeAliases(DEFAULT_EXPRESSION_ALIASES, this.config.aliases);
    this.bindings = this.meshes.map((mesh) => createBindings(mesh, this.aliases));
    this.clock = 0;
    this.blinkTimer = 0;
    this.nextBlinkAt = 1.4;
    this.speechTimer = 0;
    this.speechClock = 0;
    this.available = this.meshes.some((mesh) => mesh.targetNames.length > 0);
  }

  speak(text = '') {
    const length = String(text || '').trim().length;
    if (!length) return;
    this.speechTimer = Math.max(this.speechTimer, Math.min(2.8, 0.45 + length * 0.035));
  }

  update(dt, state = {}) {
    if (!this.available) return;
    this.clock += dt;
    this.updateBlink(dt);
    if (this.speechTimer > 0) {
      this.speechTimer = Math.max(0, this.speechTimer - dt);
      this.speechClock += dt;
    }
    const desired = this.expressionState(state);
    const alpha = 1 - Math.exp(-Math.max(0.001, dt) * 12);
    for (const binding of this.bindings) {
      applyDesired(binding, desired, alpha);
    }
  }

  expressionState(state = {}) {
    const desired = {};
    const blinkWeight = this.blinkWeight();
    if (blinkWeight > 0) {
      desired.blink = blinkWeight;
      desired.blinkLeft = blinkWeight;
      desired.blinkRight = blinkWeight;
    }
    if (this.speechTimer > 0) {
      const mouth = 0.28 + Math.abs(Math.sin(this.speechClock * 18)) * 0.5;
      desired.mouthA = mouth;
      desired.mouthO = Math.max(0, mouth - 0.28) * 0.55;
    }
    const emote = EMOTE_EXPRESSIONS[state.emoteId] || null;
    if (emote) {
      const phase = state.duration ? Math.min(1, Math.max(0, state.time / state.duration)) : 0;
      const beat = Math.abs(Math.sin(phase * Math.PI * 4));
      for (const [key, value] of Object.entries(emote)) {
        desired[key] = Math.max(desired[key] || 0, value * (0.72 + beat * 0.28));
      }
    }
    return desired;
  }

  updateBlink(dt) {
    if (this.blinkTimer > 0) {
      this.blinkTimer = Math.max(0, this.blinkTimer - dt);
      return;
    }
    if (this.clock < this.nextBlinkAt) return;
    this.blinkTimer = 0.16;
    this.nextBlinkAt = this.clock + 2.8 + Math.abs(Math.sin(this.clock * 1.77)) * 2.2;
  }

  blinkWeight() {
    if (this.blinkTimer <= 0) return 0;
    const phase = 1 - this.blinkTimer / 0.16;
    return Math.sin(Math.max(0, Math.min(1, phase)) * Math.PI);
  }

  summary() {
    const mapped = {};
    for (const semantic of Object.keys(this.aliases)) {
      const names = this.bindings
        .map((binding) => binding.targets[semantic]?.name)
        .filter(Boolean);
      mapped[semantic] = [...new Set(names)];
    }
    const targetNames = [...new Set(this.meshes.flatMap((mesh) => mesh.targetNames))].slice(0, 128);
    return {
      available: this.available,
      meshCount: this.meshes.length,
      morphTargetCount: targetNames.length,
      mapped,
      mappedCount: Object.values(mapped).filter((names) => names.length).length,
      targetNames
    };
  }
}

function collectMorphMeshes(root) {
  const meshes = [];
  root.traverse((object) => {
    if (!object.isMesh || !object.morphTargetDictionary || !object.morphTargetInfluences) return;
    const targetNames = Object.keys(object.morphTargetDictionary);
    if (!targetNames.length) return;
    meshes.push({
      object,
      dictionary: object.morphTargetDictionary,
      influences: object.morphTargetInfluences,
      targetNames
    });
  });
  return meshes;
}

function createBindings(mesh, aliases) {
  const targets = {};
  for (const [semantic, terms] of Object.entries(aliases)) {
    const found = findTarget(mesh, terms);
    if (found) targets[semantic] = found;
  }
  return { mesh, targets };
}

function findTarget(mesh, terms) {
  const entries = mesh.targetNames.map((name) => ({
    name,
    index: mesh.dictionary[name],
    normalized: normalizeName(name)
  }));
  for (const term of terms) {
    const needle = normalizeName(term);
    if (!needle) continue;
    const exact = entries.find((entry) => entry.normalized === needle);
    if (exact) return exact;
    const partial = needle.length > 1 ? entries.find((entry) => entry.normalized.includes(needle)) : null;
    if (partial) return partial;
  }
  return null;
}

function applyDesired(binding, desired, alpha) {
  for (const [semantic, target] of Object.entries(binding.targets)) {
    const value = Math.max(0, Math.min(1, desired[semantic] || 0));
    const current = Number(binding.mesh.influences[target.index]) || 0;
    binding.mesh.influences[target.index] = current + (value - current) * alpha;
  }
}

function mergeAliases(base, aliases = {}) {
  const merged = Object.fromEntries(Object.entries(base).map(([key, value]) => [key, [...value]]));
  for (const [key, value] of Object.entries(aliases || {})) {
    const values = Array.isArray(value) ? value : [value];
    merged[key] = [...values.map(String), ...(merged[key] || [])];
  }
  return merged;
}

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]/gu, '');
}
