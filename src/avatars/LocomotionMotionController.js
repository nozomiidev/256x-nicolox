import { locomotionMotionForTemplate } from '../emotes/locomotionMotions.js';
import { sampleMotion } from '../emotes/MotionStudio.js';

const DEFAULT_SETTINGS = {
  enabled: true,
  walkRunThreshold: 0.86,
  speedSmoothing: 0.14,
  blendIn: 0.12,
  blendOut: 0.2,
  rootWeight: 0.38,
  poseWeight: 0.72,
  airborneWeight: 0.68,
  landingWeight: 0.82
};

export class LocomotionMotionController {
  constructor({ settings = {} } = {}) {
    this.settings = { ...DEFAULT_SETTINGS, ...(settings || {}) };
    this.motions = {
      walk: locomotionMotionForTemplate('walk-loop'),
      run: locomotionMotionForTemplate('run-loop'),
      jump: locomotionMotionForTemplate('jump-arc'),
      land: locomotionMotionForTemplate('land-settle')
    };
    this.clock = 0;
    this.airTime = 0;
    this.landTime = Infinity;
    this.wasGrounded = true;
    this.smoothedSpeed = 0;
    this.currentWeight = 0;
    this.currentTemplate = 'idle';
    this.lastMotionTemplate = 'walk';
    this.lastSummary = {
      enabled: this.settings.enabled,
      active: false,
      template: 'idle',
      weight: 0,
      targetWeight: 0,
      localTime: 0,
      speed: 0,
      forward: 0,
      strafe: 0,
      turn: 0,
      poseMask: 0
    };
  }

  update(dt, locomotion = {}, motionState = {}, clipState = {}) {
    const delta = Math.max(0, Number(dt) || 0);
    const grounded = locomotion.grounded !== false;
    const rawSpeed = Math.max(0, Number(locomotion.speed) || 0);
    this.smoothedSpeed = approach(this.smoothedSpeed, rawSpeed, delta, this.settings.speedSmoothing);
    if (!grounded) {
      this.airTime += delta;
    } else if (!this.wasGrounded) {
      this.landTime = 0;
      this.airTime = 0;
    } else if (Number.isFinite(this.landTime)) {
      this.landTime += delta;
    }
    this.wasGrounded = grounded;

    const blocked = Boolean(motionState?.active || clipState?.controlsRig || clipState?.manualPreview);
    if (!this.settings.enabled || blocked) {
      this.currentWeight = 0;
      this.currentTemplate = 'blocked';
      return this.storeSummary(null, 0, 'blocked', 0, 0);
    }

    if (!grounded) {
      return this.sampleWeighted(
        'jump',
        Math.min(this.motions.jump?.duration || 1, this.airTime * 1.05),
        this.settings.airborneWeight,
        locomotion,
        delta
      );
    }

    const landDuration = this.motions.land?.duration || 0.72;
    if (this.landTime < landDuration) {
      const fade = 1 - Math.min(1, this.landTime / landDuration);
      return this.sampleWeighted('land', this.landTime, this.settings.landingWeight * fade, locomotion, delta);
    }

    if (locomotion.moving || this.smoothedSpeed > 0.035) {
      const kind = this.smoothedSpeed >= this.settings.walkRunThreshold ? 'run' : 'walk';
      this.clock += delta * (0.88 + Math.min(1.7, this.smoothedSpeed) * 0.42);
      const baseWeight = Math.min(1, Math.max(0.25, this.smoothedSpeed));
      const targetWeight = locomotion.moving ? this.settings.poseWeight * baseWeight : 0;
      return this.sampleWeighted(kind, this.clock, targetWeight, locomotion, delta);
    }

    if (this.currentWeight > 0.01 && this.lastMotionTemplate !== 'idle') {
      this.clock += delta * 0.88;
      return this.sampleWeighted(this.lastMotionTemplate, this.clock, 0, locomotion, delta);
    }

    this.currentTemplate = 'idle';
    this.currentWeight = 0;
    return this.storeSummary(null, 0, 'idle', 0, 0);
  }

  sampleWeighted(kind, time, targetWeight, locomotion = {}, dt = 0) {
    if (this.currentTemplate !== kind) this.currentTemplate = kind;
    const duration = targetWeight > this.currentWeight ? this.settings.blendIn : this.settings.blendOut;
    this.currentWeight = approach(this.currentWeight, clamp01(targetWeight), dt, duration);
    if (targetWeight <= 0 && this.currentWeight < 0.015) this.currentWeight = 0;
    if (kind === 'walk' || kind === 'run') this.lastMotionTemplate = kind;
    return this.sample(kind, time, this.currentWeight, targetWeight, locomotion);
  }

  sample(kind, time, weight, targetWeight, locomotion = {}) {
    const motion = this.motions[kind];
    if (!motion) return this.storeSummary(null, 0, 'missing', 0, targetWeight);
    const sampled = sampleMotion(motion, time);
    const frame = {
      ...sampled.frame,
      weight: clamp01(weight),
      runtimeLocomotion: {
        template: kind,
        rootWeight: this.settings.rootWeight,
        targetWeight: clamp01(targetWeight),
        blendWeight: clamp01(weight),
        smoothedSpeed: round(this.smoothedSpeed),
        speed: Number(locomotion.speed) || 0,
        forward: clampSigned(locomotion.forward, 0),
        strafe: clampSigned(locomotion.strafe, 0),
        turn: clampSigned(locomotion.turn, 0),
        grounded: locomotion.grounded !== false
      }
    };
    return this.storeSummary(frame, frame.weight, kind, sampled.frame.time || 0, targetWeight);
  }

  storeSummary(frame, weight, template, localTime, targetWeight) {
    this.lastSummary = {
      enabled: this.settings.enabled,
      active: Boolean(frame && weight > 0.01),
      template,
      weight: round(weight),
      targetWeight: round(targetWeight),
      localTime: round(localTime),
      speed: round(this.smoothedSpeed),
      forward: round(frame?.runtimeLocomotion?.forward || 0),
      strafe: round(frame?.runtimeLocomotion?.strafe || 0),
      turn: round(frame?.runtimeLocomotion?.turn || 0),
      poseMask: frame?.poseMask?.length || 0
    };
    return {
      active: this.lastSummary.active,
      frame,
      template,
      weight,
      localTime
    };
  }

  summary() {
    return { ...this.lastSummary };
  }
}

function round(value) {
  return Number((Number(value) || 0).toFixed(3));
}

function clamp01(value) {
  return Math.max(0, Math.min(1, Number(value) || 0));
}

function clampSigned(value, fallback = 0) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(-1, Math.min(1, number));
}

function approach(current, target, dt, duration) {
  const safeCurrent = Number(current) || 0;
  const safeTarget = Number(target) || 0;
  const safeDuration = Math.max(0, Number(duration) || 0);
  if (!safeDuration) return safeTarget;
  const t = Math.min(1, Math.max(0, Number(dt) || 0) / safeDuration);
  return safeCurrent + (safeTarget - safeCurrent) * t;
}
