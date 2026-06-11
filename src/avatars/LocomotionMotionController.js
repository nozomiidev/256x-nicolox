import { locomotionMotionForTemplate } from '../emotes/locomotionMotions.js';
import { sampleMotion } from '../emotes/MotionStudio.js';

const DEFAULT_SETTINGS = {
  enabled: true,
  walkRunThreshold: 0.86,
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
    this.lastSummary = {
      enabled: this.settings.enabled,
      active: false,
      template: 'idle',
      weight: 0,
      localTime: 0,
      poseMask: 0
    };
  }

  update(dt, locomotion = {}, motionState = {}, clipState = {}) {
    const delta = Math.max(0, Number(dt) || 0);
    const grounded = locomotion.grounded !== false;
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
    if (!this.settings.enabled || blocked) return this.storeSummary(null, 0, 'blocked', 0);

    if (!grounded) {
      return this.sample('jump', Math.min(this.motions.jump?.duration || 1, this.airTime * 1.05), this.settings.airborneWeight, locomotion);
    }

    const landDuration = this.motions.land?.duration || 0.72;
    if (this.landTime < landDuration) {
      const fade = 1 - Math.min(1, this.landTime / landDuration);
      return this.sample('land', this.landTime, this.settings.landingWeight * fade, locomotion);
    }

    if (locomotion.moving) {
      const speed = Math.max(0, Number(locomotion.speed) || 0);
      const kind = speed >= this.settings.walkRunThreshold ? 'run' : 'walk';
      this.clock += delta * (0.88 + Math.min(1.7, speed) * 0.42);
      const baseWeight = Math.min(1, Math.max(0.25, speed));
      return this.sample(kind, this.clock, this.settings.poseWeight * baseWeight, locomotion);
    }

    return this.storeSummary(null, 0, 'idle', 0);
  }

  sample(kind, time, weight, locomotion = {}) {
    const motion = this.motions[kind];
    if (!motion) return this.storeSummary(null, 0, 'missing', 0);
    const sampled = sampleMotion(motion, time);
    const frame = {
      ...sampled.frame,
      weight: Math.max(0, Math.min(1, Number(weight) || 0)),
      runtimeLocomotion: {
        template: kind,
        rootWeight: this.settings.rootWeight,
        speed: Number(locomotion.speed) || 0,
        grounded: locomotion.grounded !== false
      }
    };
    return this.storeSummary(frame, frame.weight, kind, sampled.frame.time || 0);
  }

  storeSummary(frame, weight, template, localTime) {
    this.lastSummary = {
      enabled: this.settings.enabled,
      active: Boolean(frame && weight > 0.01),
      template,
      weight: round(weight),
      localTime: round(localTime),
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
