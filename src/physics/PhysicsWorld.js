import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { clamp } from '../utils/throttle.js';

export class PhysicsWorld {
  constructor() {
    this.bodies = new Map();
    this.staticBoxes = [];
  }

  createPlayerBody(id, position = [0, 0, 0]) {
    const body = {
      id,
      position: new THREE.Vector3(position[0], position[1], position[2]),
      velocity: new THREE.Vector3(),
      radius: WORLD_CONFIG.avatarRadius,
      height: WORLD_CONFIG.avatarHeight,
      grounded: true
    };
    this.bodies.set(id, body);
    return body;
  }

  removeBody(id) {
    this.bodies.delete(id);
  }

  addStaticBox(center, size, tag = 'box') {
    this.staticBoxes.push({
      center: new THREE.Vector3(center[0], center[1], center[2]),
      size: new THREE.Vector3(size[0], size[1], size[2]),
      tag
    });
  }

  stepPlayer(body, input, dt) {
    const desired = input.move.clone();
    if (desired.lengthSq() > 1) desired.normalize();
    desired.multiplyScalar(WORLD_CONFIG.moveSpeed);
    body.velocity.x = desired.x;
    body.velocity.z = desired.z;
    body.velocity.y += WORLD_CONFIG.gravity * dt;
    if (input.jump && body.grounded) {
      body.velocity.y = WORLD_CONFIG.jumpSpeed;
      body.grounded = false;
    }

    body.position.addScaledVector(body.velocity, dt);

    if (body.position.y <= 0) {
      body.position.y = 0;
      body.velocity.y = 0;
      body.grounded = true;
    }

    const limit = WORLD_CONFIG.bounds - body.radius;
    body.position.x = clamp(body.position.x, -limit, limit);
    body.position.z = clamp(body.position.z, -limit, limit);
    this.resolveStatic(body);
  }

  resolveStatic(body) {
    for (const box of this.staticBoxes) {
      const half = box.size.clone().multiplyScalar(0.5);
      const min = box.center.clone().sub(half);
      const max = box.center.clone().add(half);
      if (body.position.y > max.y + 0.2) continue;
      const closestX = clamp(body.position.x, min.x, max.x);
      const closestZ = clamp(body.position.z, min.z, max.z);
      const dx = body.position.x - closestX;
      const dz = body.position.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq >= body.radius * body.radius || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const push = (body.radius - dist) / dist;
      body.position.x += dx * push;
      body.position.z += dz * push;
    }
  }
}
