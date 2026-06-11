import * as THREE from 'three';

const TMP_VECTOR = new THREE.Vector3();

const DEFAULT_SETTINGS = {
  intensity: 1,
  locomotion: 1,
  emote: 1,
  head: 1,
  torso: 1,
  arms: 1,
  hands: 1,
  legs: 0.65
};

export class SecondaryMotionController {
  constructor({ root, visual, rig, settings = {} }) {
    this.root = root;
    this.visual = visual;
    this.rig = rig;
    this.settings = normalizeSettings(settings);
    this.previousRoot = new THREE.Vector3();
    this.previousVisual = new THREE.Vector3();
    this.previousYaw = 0;
    this.motion = {
      forward: 0,
      lateral: 0,
      vertical: 0,
      yaw: 0,
      energy: 0,
      airborne: 0
    };
    this.initialized = false;
    this.last = {
      available: false,
      active: false,
      skippedByClip: false,
      intensity: 0,
      forward: 0,
      lateral: 0,
      vertical: 0,
      yaw: 0,
      airborne: 0
    };
  }

  update(dt, locomotion = {}, motionState = {}, clipState = {}) {
    const deltaTime = Math.max(0.001, Math.min(0.08, Number(dt) || 0.016));
    const available = Boolean(this.rig?.available);
    if (!this.initialized) {
      this.captureFrame();
      this.last.available = available;
      return this.last;
    }

    const raw = this.sampleMotion(deltaTime, locomotion, motionState);
    const alpha = 1 - Math.exp(-deltaTime * 12);
    this.motion.forward = damp(this.motion.forward, raw.forward, alpha);
    this.motion.lateral = damp(this.motion.lateral, raw.lateral, alpha);
    this.motion.vertical = damp(this.motion.vertical, raw.vertical, alpha);
    this.motion.yaw = damp(this.motion.yaw, raw.yaw, alpha);
    this.motion.airborne = damp(this.motion.airborne, raw.airborne, alpha);
    this.motion.energy = damp(this.motion.energy, raw.energy, 1 - Math.exp(-deltaTime * 9));

    const skippedByClip = Boolean(clipState?.controlsRig);
    if (available && !skippedByClip) this.applyLayer(motionState);
    this.last = {
      available,
      active: available && !skippedByClip && this.motion.energy > 0.015,
      skippedByClip,
      intensity: round(this.motion.energy),
      forward: round(this.motion.forward),
      lateral: round(this.motion.lateral),
      vertical: round(this.motion.vertical),
      yaw: round(this.motion.yaw),
      airborne: round(this.motion.airborne)
    };
    this.captureFrame();
    return this.last;
  }

  sampleMotion(dt, locomotion = {}, motionState = {}) {
    const rootDelta = TMP_VECTOR.copy(this.root.position).sub(this.previousRoot);
    const speed = Math.min(6, rootDelta.length() / dt);
    const yaw = this.root.rotation.y + this.visual.rotation.y;
    const yawVelocity = clamp(angleDelta(yaw, this.previousYaw) / dt, -8, 8);
    const sin = Math.sin(this.root.rotation.y);
    const cos = Math.cos(this.root.rotation.y);
    const vx = rootDelta.x / dt;
    const vz = rootDelta.z / dt;
    const forward = clamp((sin * vx + cos * vz) * 0.22, -1.4, 1.4);
    const lateral = clamp((cos * vx - sin * vz) * 0.22, -1.4, 1.4);
    const visualVertical = clamp((this.visual.position.y - this.previousVisual.y) / dt, -4, 4);
    const locomotionAmount = Math.min(1, Math.max(Number(locomotion.speed) || 0, speed * 0.28));
    const emoteAmount = motionState?.active ? clamp01(motionState.weight ?? 1) : 0;
    const airborne = locomotion.grounded === false ? 1 : 0;
    const energy = clamp01(
      locomotionAmount * 0.58 * this.settings.locomotion +
        Math.abs(forward) * 0.18 +
        Math.abs(lateral) * 0.16 +
        Math.abs(visualVertical) * 0.18 +
        Math.abs(yawVelocity) * 0.07 +
        emoteAmount * 0.45 * this.settings.emote +
        airborne * 0.22
    );
    return {
      forward,
      lateral,
      vertical: visualVertical,
      yaw: yawVelocity,
      airborne,
      energy
    };
  }

  applyLayer(motionState = {}) {
    const amount = this.motion.energy * this.settings.intensity;
    if (amount <= 0.002) return;
    const forward = clamp(this.motion.forward, -1.2, 1.2);
    const lateral = clamp(this.motion.lateral, -1.2, 1.2);
    const vertical = clamp(this.motion.vertical, -2.2, 2.2);
    const yaw = clamp(this.motion.yaw, -5, 5);
    const airborne = this.motion.airborne;
    const emote = motionState?.active ? clamp01(motionState.weight ?? 1) : 0;
    const beat = Math.sin((motionState?.localTime || 0) * Math.PI * 4) * emote;
    const torso = amount * this.settings.torso;
    const head = amount * this.settings.head;
    const arms = amount * this.settings.arms;
    const hands = amount * this.settings.hands;
    const legs = amount * this.settings.legs;

    this.rig.additiveRotate('hips', clamp(vertical * 0.012 - forward * 0.018, -0.06, 0.06) * torso, 0, clamp(lateral * 0.045 + yaw * 0.012, -0.12, 0.12) * torso);
    this.rig.additiveRotate('spine', clamp(-forward * 0.05 - airborne * 0.08 + beat * 0.018, -0.16, 0.12) * torso, clamp(-yaw * 0.025, -0.12, 0.12) * torso, clamp(-lateral * 0.07 - yaw * 0.012, -0.16, 0.16) * torso);
    this.rig.additiveRotate('head', clamp(forward * 0.035 + airborne * 0.04, -0.08, 0.12) * head, clamp(yaw * 0.04 - lateral * 0.035, -0.18, 0.18) * head, clamp(lateral * 0.055 + yaw * 0.01, -0.14, 0.14) * head);

    const armLag = clamp(-forward * 0.04 + Math.abs(vertical) * 0.015 + airborne * 0.12, -0.08, 0.18);
    const yawLag = clamp(yaw * 0.035, -0.18, 0.18);
    const sideLag = clamp(lateral * 0.055, -0.16, 0.16);
    this.rig.additiveRotate('leftUpperArm', armLag * arms, -yawLag * arms, (sideLag + airborne * 0.08) * arms);
    this.rig.additiveRotate('rightUpperArm', armLag * arms, -yawLag * arms, (sideLag - airborne * 0.08) * arms);
    this.rig.additiveRotate('leftLowerArm', clamp(vertical * 0.018 + beat * 0.035, -0.08, 0.08) * arms, 0, clamp(sideLag * 0.8, -0.1, 0.1) * arms);
    this.rig.additiveRotate('rightLowerArm', clamp(vertical * 0.018 - beat * 0.035, -0.08, 0.08) * arms, 0, clamp(sideLag * 0.8, -0.1, 0.1) * arms);
    this.rig.additiveRotate('leftHand', clamp(vertical * 0.028 + yawLag * 0.45, -0.12, 0.12) * hands, clamp(-yawLag, -0.11, 0.11) * hands, clamp(sideLag, -0.12, 0.12) * hands);
    this.rig.additiveRotate('rightHand', clamp(vertical * 0.028 + yawLag * 0.45, -0.12, 0.12) * hands, clamp(-yawLag, -0.11, 0.11) * hands, clamp(sideLag, -0.12, 0.12) * hands);

    if (airborne > 0.02 || Math.abs(vertical) > 0.1) {
      const brace = clamp(airborne * 0.16 - vertical * 0.025, -0.08, 0.18) * legs;
      this.rig.additiveRotate('leftUpperLeg', brace, 0, clamp(-lateral * 0.025, -0.05, 0.05) * legs);
      this.rig.additiveRotate('rightUpperLeg', brace, 0, clamp(-lateral * 0.025, -0.05, 0.05) * legs);
      this.rig.additiveRotate('leftFoot', clamp(vertical * 0.025, -0.08, 0.08) * legs, 0, 0);
      this.rig.additiveRotate('rightFoot', clamp(vertical * 0.025, -0.08, 0.08) * legs, 0, 0);
    }
  }

  captureFrame() {
    this.previousRoot.copy(this.root.position);
    this.previousVisual.copy(this.visual.position);
    this.previousYaw = this.root.rotation.y + this.visual.rotation.y;
    this.initialized = true;
  }

  summary() {
    return { ...this.last, settings: { ...this.settings } };
  }
}

function normalizeSettings(settings = {}) {
  const normalized = { ...DEFAULT_SETTINGS };
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    normalized[key] = clampNumber(settings?.[key], normalized[key], 0, 2);
  }
  return normalized;
}

function angleDelta(a = 0, b = 0) {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function damp(current, target, amount) {
  return current + (target - current) * clamp01(amount);
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}

function clamp(value, min, max) {
  const number = Number(value) || 0;
  return Math.max(min, Math.min(max, number));
}

function round(value) {
  return Number((Number(value) || 0).toFixed(3));
}
