import { WORLD_CONFIG } from '../config/constants.js';
import { sampleMotion } from './MotionStudio.js';

export class EmoteController {
  constructor(visual, rig = null) {
    this.visual = visual;
    this.rig = rig;
    this.active = null;
    this.time = 0;
    this.duration = 1;
    this.clock = 0;
  }

  play(id, duration = 1.2, motion = null) {
    this.active = id;
    this.motion = motion;
    this.time = 0;
    this.duration = duration;
  }

  update(dt, locomotion = {}) {
    this.clock += dt;
    this.time += dt;
    const id = this.active;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.visual.scale.set(1, 1, 1);
    const movingBob = locomotion.moving ? Math.abs(Math.sin(this.clock * 8.2)) * 0.035 : 0;
    this.visual.position.y += movingBob;
    const t = Math.min(1, this.time / this.duration);
    const wave = Math.sin(t * Math.PI * 2);
    const beat = Math.abs(Math.sin(t * Math.PI * 4));
    this.rig?.reset();
    if (this.motion) {
      const sample = sampleMotion(this.motion, this.time);
      this.applyMotionFrame(sample.frame);
      this.rig?.apply(this.clock, locomotion, { id: 'dance', phase: sample.phase, beat }, sample.frame);
    } else {
      this.rig?.apply(this.clock, locomotion, id ? { id, phase: t, beat } : null);
    }

    if (!id) return;
    if (this.motion) {
      if (this.time >= this.duration && !this.motion.loop) {
        this.active = null;
        this.motion = null;
      }
      return;
    }

    if (id === 'wave') {
      this.visual.rotation.z = wave * 0.18;
      this.visual.rotation.y = Math.sin(t * Math.PI * 6) * 0.16;
    }
    if (id === 'clap') {
      const pulse = 1 + beat * 0.08;
      this.visual.scale.set(1 - beat * 0.05, pulse, 1 - beat * 0.05);
    }
    if (id === 'jump') {
      this.visual.position.y = Math.sin(t * Math.PI) * 0.45;
    }
    if (id === 'sit') {
      this.visual.position.y = -WORLD_CONFIG.avatarHeight * 0.28 * Math.sin(t * Math.PI);
      this.visual.rotation.x = -0.22 * Math.sin(t * Math.PI);
    }
    if (id === 'dance') {
      this.visual.rotation.y = t * Math.PI * 2;
      this.visual.position.y = beat * 0.18;
      this.visual.rotation.z = wave * 0.12;
    }
    if (id === 'point') {
      this.visual.rotation.x = -0.18 * Math.sin(t * Math.PI);
      this.visual.position.z = -0.12 * Math.sin(t * Math.PI);
    }

    if (this.time >= this.duration) {
      this.active = null;
      this.motion = null;
    }
  }

  applyMotionFrame(frame) {
    const root = frame?.root;
    if (!root) return;
    this.visual.position.x += root.x || 0;
    this.visual.position.y += root.y || 0;
    this.visual.position.z += root.z || 0;
    this.visual.rotation.x += root.rotX || 0;
    this.visual.rotation.y += root.rotY || 0;
    this.visual.rotation.z += root.rotZ || 0;
    const scale = root.scale || 1;
    this.visual.scale.multiplyScalar(scale);
  }
}
