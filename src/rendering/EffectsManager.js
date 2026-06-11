import * as THREE from 'three';

const COLOR_BY_KIND = {
  coin: '#f4d35e',
  switch: '#2a9d8f',
  emote: '#48cae4',
  motion: '#e76f51',
  trail: '#ff9f1c',
  impact: '#ff6b35',
  prop: '#b8f2e6',
  equip: '#ffd166',
  near: '#90be6d',
  footstep: '#d8c7a5'
};

export class EffectsManager {
  constructor({ renderer, bus }) {
    this.renderer = renderer;
    this.scene = renderer.scene;
    this.effects = [];
    this.trailGeometry = new THREE.PlaneGeometry(1, 1);
    this.impactGeometry = new THREE.ConeGeometry(0.045, 0.2, 5, 1);
    this.stats = { bursts: 0, rings: 0, footsteps: 0, trails: 0, impacts: 0 };
    bus.on('fx:burst', (event) => this.burst(event));
    bus.on('fx:ring', (event) => this.ring(event));
    bus.on('fx:footstep', (event) => this.footstep(event));
    bus.on('fx:motionTrail', (event) => this.motionTrail(event));
    bus.on('fx:impact', (event) => this.impact(event));
  }

  burst({ position = [0, 0, 0], kind = 'emote', count = 9, color } = {}) {
    this.stats.bursts += 1;
    const origin = toVector(position).add(new THREE.Vector3(0, 0.28, 0));
    const material = new THREE.MeshStandardMaterial({
      color: color || COLOR_BY_KIND[kind] || COLOR_BY_KIND.emote,
      emissive: color || COLOR_BY_KIND[kind] || COLOR_BY_KIND.emote,
      emissiveIntensity: 0.45,
      roughness: 0.5,
      transparent: true,
      opacity: 0.92
    });
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045, 0), material.clone());
      mesh.position.copy(origin);
      mesh.castShadow = false;
      const angle = (Math.PI * 2 * i) / count;
      const lift = 0.45 + (i % 3) * 0.08;
      const speed = 1.1 + (i % 4) * 0.18;
      this.scene.add(mesh);
      this.effects.push({
        object: mesh,
        age: 0,
        life: 0.72,
        velocity: new THREE.Vector3(Math.cos(angle) * speed, lift, Math.sin(angle) * speed),
        kind: 'particle'
      });
    }
  }

  ring({ position = [0, 0, 0], kind = 'emote', color } = {}) {
    this.stats.rings += 1;
    const mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.26, 0.012, 6, 36),
      new THREE.MeshBasicMaterial({
        color: color || COLOR_BY_KIND[kind] || COLOR_BY_KIND.emote,
        transparent: true,
        opacity: 0.72,
        depthWrite: false
      })
    );
    mesh.position.copy(toVector(position)).add(new THREE.Vector3(0, 0.04, 0));
    mesh.rotation.x = Math.PI / 2;
    this.scene.add(mesh);
    this.effects.push({ object: mesh, age: 0, life: 0.95, kind: 'ring' });
  }

  footstep({ position = [0, 0, 0], rotationY = 0, side = 'left', speed = 1, color } = {}) {
    this.stats.footsteps += 1;
    const tint = color || COLOR_BY_KIND.footstep;
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 12),
      new THREE.MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity: 0.38,
        depthWrite: false
      })
    );
    mesh.position.copy(toVector(position));
    mesh.position.y += 0.012;
    mesh.rotation.set(-Math.PI / 2, 0, -rotationY + (side === 'left' ? -0.08 : 0.08));
    mesh.scale.set(0.54, 1 + Math.min(0.6, speed * 0.18), 1);
    this.scene.add(mesh);
    this.effects.push({ object: mesh, age: 0, life: 0.62, kind: 'footstep' });

    if (speed > 0.45) {
      this.burst({
        position: mesh.position,
        kind: 'footstep',
        count: Math.min(5, 2 + Math.round(speed * 2)),
        color: tint
      });
    }
  }

  motionTrail({ position = [0, 0, 0], rotationY = 0, kind = 'motion', intensity = 0.5, color } = {}) {
    if (this.effects.length > 180) return;
    this.stats.trails += 1;
    const safeIntensity = clamp(Number(intensity) || 0.5, 0.15, 1);
    const tint = color || COLOR_BY_KIND[kind] || COLOR_BY_KIND.motion;
    const mesh = new THREE.Mesh(
      this.trailGeometry,
      new THREE.MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity: 0.26 + safeIntensity * 0.24,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending
      })
    );
    mesh.userData.sharedGeometry = true;
    mesh.position.copy(toVector(position));
    mesh.rotation.set(0, Math.PI / 2 - rotationY, 0);
    mesh.scale.set(0.2 + safeIntensity * 0.52, 0.055 + safeIntensity * 0.075, 1);
    this.scene.add(mesh);
    this.effects.push({
      object: mesh,
      age: 0,
      life: 0.28 + safeIntensity * 0.2,
      kind: 'trail',
      baseScale: mesh.scale.clone(),
      drift: new THREE.Vector3(0, 0.18 + safeIntensity * 0.12, 0)
    });
  }

  impact({ position = [0, 0, 0], rotationY = 0, kind = 'motion', intensity = 0.65, color } = {}) {
    if (this.effects.length > 180) return;
    this.stats.impacts += 1;
    const safeIntensity = clamp(Number(intensity) || 0.65, 0.25, 1);
    const tint = color || COLOR_BY_KIND[kind] || COLOR_BY_KIND.motion;
    const origin = toVector(position).add(new THREE.Vector3(0, 0.08, 0));
    this.ring({ position: origin, kind, color: tint });
    const count = 3 + Math.round(safeIntensity * 4);
    for (let i = 0; i < count; i += 1) {
      const mesh = new THREE.Mesh(
        this.impactGeometry,
        new THREE.MeshBasicMaterial({
          color: tint,
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      mesh.userData.sharedGeometry = true;
      const angle = rotationY + (Math.PI * 2 * i) / count;
      mesh.position.copy(origin).add(new THREE.Vector3(Math.sin(angle) * 0.08, 0.02, Math.cos(angle) * 0.08));
      mesh.rotation.set(0.35 + safeIntensity * 0.25, angle, 0);
      mesh.scale.setScalar(0.8 + safeIntensity * 0.8);
      this.scene.add(mesh);
      this.effects.push({
        object: mesh,
        age: 0,
        life: 0.38,
        kind: 'impact',
        velocity: new THREE.Vector3(Math.sin(angle) * 0.18, 0.42 + safeIntensity * 0.2, Math.cos(angle) * 0.18)
      });
    }
  }

  update(dt) {
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const effect = this.effects[i];
      effect.age += dt;
      const t = Math.min(1, effect.age / effect.life);
      if (effect.kind === 'particle') {
        effect.velocity.y -= 1.5 * dt;
        effect.object.position.addScaledVector(effect.velocity, dt);
        effect.object.scale.setScalar(1 - t * 0.65);
      } else if (effect.kind === 'ring') {
        const scale = 1 + t * 2.2;
        effect.object.scale.set(scale, scale, scale);
      } else if (effect.kind === 'footstep') {
        effect.object.scale.x *= 1 + dt * 0.18;
        effect.object.scale.y *= 1 + dt * 0.08;
      } else if (effect.kind === 'trail') {
        effect.object.position.addScaledVector(effect.drift, dt);
        effect.object.scale.x = effect.baseScale.x * (1 + t * 0.45);
        effect.object.scale.y = effect.baseScale.y * (1 - t * 0.2);
      } else if (effect.kind === 'impact') {
        effect.velocity.y -= 0.8 * dt;
        effect.object.position.addScaledVector(effect.velocity, dt);
        effect.object.rotation.x += dt * 1.8;
      }
      const materials = Array.isArray(effect.object.material) ? effect.object.material : [effect.object.material];
      materials.forEach((material) => {
        if (material) material.opacity = Math.max(0, 1 - t);
      });
      if (effect.age >= effect.life) {
        disposeObject(effect.object);
        this.effects.splice(i, 1);
      }
    }
  }

  summary() {
    return {
      active: this.effects.length,
      footsteps: this.effects.filter((effect) => effect.kind === 'footstep').length,
      particles: this.effects.filter((effect) => effect.kind === 'particle').length,
      trails: this.effects.filter((effect) => effect.kind === 'trail').length,
      impacts: this.effects.filter((effect) => effect.kind === 'impact').length,
      totalFootsteps: this.stats.footsteps,
      totalTrails: this.stats.trails,
      totalImpacts: this.stats.impacts
    };
  }
}

function toVector(value) {
  if (value?.isVector3) return value.clone();
  if (Array.isArray(value)) return new THREE.Vector3(value[0] || 0, value[1] || 0, value[2] || 0);
  if (value && typeof value === 'object') return new THREE.Vector3(value.x || 0, value.y || 0, value.z || 0);
  return new THREE.Vector3();
}

function disposeObject(object) {
  object.removeFromParent();
  object.traverse((child) => {
    if (!child.userData?.sharedGeometry) child.geometry?.dispose?.();
    if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose?.());
    else child.material?.dispose?.();
  });
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
