import * as THREE from 'three';

const COLOR_BY_KIND = {
  coin: '#f4d35e',
  switch: '#2a9d8f',
  emote: '#48cae4',
  motion: '#e76f51',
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
    this.stats = { bursts: 0, rings: 0, footsteps: 0 };
    bus.on('fx:burst', (event) => this.burst(event));
    bus.on('fx:ring', (event) => this.ring(event));
    bus.on('fx:footstep', (event) => this.footstep(event));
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
      totalFootsteps: this.stats.footsteps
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
    child.geometry?.dispose?.();
    if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose?.());
    else child.material?.dispose?.();
  });
}
