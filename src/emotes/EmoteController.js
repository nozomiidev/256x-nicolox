import { WORLD_CONFIG } from '../config/constants.js';
import { builtInMotionForEmote } from './builtinMotions.js';
import { normalizeMotion, sampleMotion } from './MotionStudio.js';

export class EmoteController {
  constructor(visual, rig = null, { onEvent = null } = {}) {
    this.visual = visual;
    this.rig = rig;
    this.onEvent = onEvent;
    this.active = null;
    this.time = 0;
    this.previousTime = 0;
    this.duration = 1;
    this.clock = 0;
    this.clipDriven = false;
    this.firedEvents = new Set();
  }

  play(id, duration = 1.2, motion = null) {
    this.active = id;
    const sourceMotion = motion || builtInMotionForEmote(id);
    this.motion = sourceMotion ? normalizeMotion(sourceMotion) : null;
    this.time = 0;
    this.previousTime = 0;
    this.duration = motion ? duration : this.motion?.duration || duration;
    this.firedEvents.clear();
  }

  setClipDriven(value) {
    this.clipDriven = Boolean(value);
  }

  motionState() {
    const duration = Math.max(0.001, Number(this.motion?.duration) || this.duration || 1);
    const localTime = this.motion?.loop ? ((this.time % duration) + duration) % duration : Math.min(duration, Math.max(0, this.time));
    return {
      active: this.active,
      hasMotion: Boolean(this.motion),
      clipDriven: this.clipDriven,
      time: this.time,
      localTime,
      duration,
      phase: localTime / duration,
      weight: this.motion ? motionWeight(this.motion, this.time) : this.active ? 1 : 0
    };
  }

  update(dt, locomotion = {}, { applyRig = true, rootMotionScale = 1, locomotionFrame = null } = {}) {
    this.clock += dt;
    this.previousTime = this.time;
    this.time += dt;
    const id = this.active;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.visual.scale.set(1, 1, 1);
    const movingBob = locomotion.moving ? Math.abs(Math.sin(this.clock * 8.2)) * 0.035 : 0;
    this.visual.position.y += movingBob;
    if (!this.active && locomotionFrame) this.applyLocomotionFrame(locomotionFrame);
    const t = Math.min(1, this.time / this.duration);
    const wave = Math.sin(t * Math.PI * 2);
    const beat = Math.abs(Math.sin(t * Math.PI * 4));
    if (applyRig) this.rig?.reset();
    if (this.motion) {
      this.dispatchMotionEvents(id, this.previousTime, this.time);
      const sample = sampleMotion(this.motion, this.time);
      const weight = motionWeight(this.motion, this.time);
      const weightedFrame = { ...sample.frame, weight };
      this.applyMotionFrame(weightedFrame, rootMotionScale * weight);
      if (applyRig) this.rig?.apply(this.clock, locomotion, { id, phase: sample.phase, beat }, weightedFrame);
    } else {
      const runtimePose = !id && locomotionFrame ? locomotionFrame : null;
      if (applyRig) this.rig?.apply(this.clock, locomotion, id ? { id, phase: t, beat } : null, runtimePose);
    }

    if (!id) return;
    if (this.motion) {
      this.applyAccentMotion(id, t, beat, rootMotionScale);
      if (this.time >= this.duration && !this.motion.loop) {
        this.active = null;
        this.motion = null;
        this.clipDriven = false;
        this.firedEvents.clear();
      }
      return;
    }

    const wholeObjectScale = this.clipDriven ? rootMotionScale : 1;
    if (id === 'wave') {
      this.visual.rotation.z = wave * 0.18 * wholeObjectScale;
      this.visual.rotation.y = Math.sin(t * Math.PI * 6) * 0.16 * wholeObjectScale;
    }
    if (id === 'clap') {
      const pulse = 1 + beat * 0.08 * wholeObjectScale;
      this.visual.scale.set(1 - beat * 0.05 * wholeObjectScale, pulse, 1 - beat * 0.05 * wholeObjectScale);
    }
    if (id === 'jump') {
      this.visual.position.y = Math.sin(t * Math.PI) * 0.45 * wholeObjectScale;
    }
    if (id === 'sit') {
      this.visual.position.y = -WORLD_CONFIG.avatarHeight * 0.28 * Math.sin(t * Math.PI) * wholeObjectScale;
      this.visual.rotation.x = -0.22 * Math.sin(t * Math.PI) * wholeObjectScale;
    }
    if (id === 'dance') {
      this.visual.rotation.y = t * Math.PI * 2 * wholeObjectScale;
      this.visual.position.y = beat * 0.18 * wholeObjectScale;
      this.visual.rotation.z = wave * 0.12 * wholeObjectScale;
    }
    if (id === 'point') {
      this.visual.rotation.x = -0.18 * Math.sin(t * Math.PI) * wholeObjectScale;
      this.visual.position.z = -0.12 * Math.sin(t * Math.PI) * wholeObjectScale;
    }

    if (this.time >= this.duration) {
      this.active = null;
      this.motion = null;
      this.clipDriven = false;
      this.firedEvents.clear();
    }
  }

  dispatchMotionEvents(id, previousTime, currentTime) {
    if (!this.motion?.frames?.length || !this.onEvent) return;
    const duration = Math.max(0.001, Number(this.motion.duration) || this.duration || 1);
    if (this.motion.loop) {
      const startLoop = Math.floor(previousTime / duration);
      const endLoop = Math.floor(currentTime / duration);
      for (let loopIndex = startLoop; loopIndex <= endLoop; loopIndex += 1) {
        const from = loopIndex === startLoop ? previousTime - loopIndex * duration : 0;
        const to = loopIndex === endLoop ? currentTime - loopIndex * duration : duration;
        this.dispatchFrameEventsInRange(id, loopIndex, from, to);
      }
      return;
    }
    this.dispatchFrameEventsInRange(id, 0, previousTime, currentTime);
  }

  dispatchFrameEventsInRange(id, loopIndex, from, to) {
    this.motion.frames.forEach((frame, index) => {
      const event = frame.event || {};
      const hasEvent = event.effect !== 'none' || event.bubble;
      if (!hasEvent) return;
      const time = Number(frame.time) || 0;
      if (time < from || time > to) return;
      const key = `${loopIndex}:${index}:${time.toFixed(3)}`;
      if (this.firedEvents.has(key)) return;
      this.firedEvents.add(key);
      this.onEvent({ id, event, frame, time, loopIndex });
    });
  }

  applyAccentMotion(id, t, beat, scale = 1) {
    if (id === 'wave') this.visual.rotation.y += Math.sin(t * Math.PI * 8) * 0.05 * scale;
    if (id === 'clap') this.visual.scale.multiplyScalar(1 + beat * 0.02 * scale);
    if (id === 'jump' && t > 0.25 && t < 0.7) this.visual.rotation.z += Math.sin(t * Math.PI * 2) * 0.04 * scale;
    if (id === 'dance') this.visual.rotation.z += Math.sin(t * Math.PI * 8) * 0.06 * scale;
    if (id === 'point') this.visual.position.z -= Math.sin(t * Math.PI) * 0.04 * scale;
  }

  applyMotionFrame(frame, scaleFactor = 1) {
    const root = frame?.root;
    if (!root) return;
    this.visual.position.x += (root.x || 0) * scaleFactor;
    this.visual.position.y += (root.y || 0) * scaleFactor;
    this.visual.position.z += (root.z || 0) * scaleFactor;
    this.visual.rotation.x += (root.rotX || 0) * scaleFactor;
    this.visual.rotation.y += (root.rotY || 0) * scaleFactor;
    this.visual.rotation.z += (root.rotZ || 0) * scaleFactor;
    const scale = root.scale || 1;
    this.visual.scale.multiplyScalar(1 + (scale - 1) * scaleFactor);
  }

  applyLocomotionFrame(frame) {
    const root = frame?.root;
    if (!root) return;
    const weight = Math.max(0, Math.min(1, Number(frame.weight) || 0));
    const rootWeight = Math.max(0, Math.min(1, Number(frame.runtimeLocomotion?.rootWeight ?? 1)));
    this.visual.position.y += (root.y || 0) * weight * rootWeight * 0.42;
    this.visual.rotation.x += (root.rotX || 0) * weight * rootWeight * 0.36;
    this.visual.rotation.z += (root.rotZ || 0) * weight * rootWeight * 0.42;
    const scale = root.scale || 1;
    this.visual.scale.multiplyScalar(1 + (scale - 1) * weight * rootWeight * 0.35);
  }
}

function motionWeight(motion, time) {
  const duration = Math.max(0.001, Number(motion?.duration) || 1);
  const fadeIn = Math.max(0, Math.min(duration, Number(motion?.transition?.fadeIn) || 0));
  const fadeOut = Math.max(0, Math.min(duration, Number(motion?.transition?.fadeOut) || 0));
  const localTime = motion?.loop ? ((time % duration) + duration) % duration : Math.min(duration, Math.max(0, time));
  const inWeight = fadeIn > 0 ? smooth01(localTime / fadeIn) : 1;
  const outTime = duration - localTime;
  const outWeight = !motion?.loop && fadeOut > 0 ? smooth01(outTime / fadeOut) : 1;
  return Math.max(0, Math.min(1, Math.min(inWeight, outWeight)));
}

function smooth01(value) {
  const x = Math.max(0, Math.min(1, value));
  return x * x * (3 - 2 * x);
}
