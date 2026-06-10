import { WORLD_CONFIG } from '../config/constants.js';

export class EmoteController {
  constructor(visual) {
    this.visual = visual;
    this.active = null;
    this.time = 0;
    this.duration = 1;
  }

  play(id, duration = 1.2) {
    this.active = id;
    this.time = 0;
    this.duration = duration;
  }

  update(dt) {
    this.time += dt;
    const id = this.active;
    this.visual.position.set(0, 0, 0);
    this.visual.rotation.set(0, 0, 0);
    this.visual.scale.set(1, 1, 1);
    if (!id) return;
    const t = Math.min(1, this.time / this.duration);
    const wave = Math.sin(t * Math.PI * 2);
    const beat = Math.abs(Math.sin(t * Math.PI * 4));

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
    }
  }
}
