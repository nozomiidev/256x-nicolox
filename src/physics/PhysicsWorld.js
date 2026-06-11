import * as THREE from 'three';
import { WORLD_CONFIG } from '../config/constants.js';
import { clamp } from '../utils/throttle.js';

const MAX_STEP_HEIGHT = 0.42;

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
      grounded: true,
      lastLaunch: null
    };
    this.bodies.set(id, body);
    return body;
  }

  removeBody(id) {
    this.bodies.delete(id);
  }

  addStaticBox(center, size, tag = 'box') {
    const entry = {
      center: new THREE.Vector3(center[0], center[1], center[2]),
      size: new THREE.Vector3(size[0], size[1], size[2]),
      tag,
      delta: new THREE.Vector3()
    };
    this.refreshStaticBox(entry);
    this.staticBoxes.push(entry);
    return entry;
  }

  updateStaticBox(tag, center, size = null) {
    let entry = this.staticBoxes.find((box) => box.tag === tag);
    if (!entry) {
      return this.addStaticBox(center, size || [1, 1, 1], tag);
    }
    const nextCenter = new THREE.Vector3(center[0], center[1], center[2]);
    entry.delta.copy(nextCenter).sub(entry.center);
    entry.center.copy(nextCenter);
    if (size) entry.size.set(size[0], size[1], size[2]);
    this.refreshStaticBox(entry);
    return entry;
  }

  refreshStaticBox(entry) {
    entry.half = entry.size.clone().multiplyScalar(0.5);
    entry.min = entry.center.clone().sub(entry.half);
    entry.max = entry.center.clone().add(entry.half);
  }

  launchPlayer(body, impulse = [0, WORLD_CONFIG.jumpSpeed, 0], surface = 'launcher') {
    if (!body) return;
    const launch = impulse.isVector3
      ? impulse
      : new THREE.Vector3(Number(impulse[0]) || 0, Number(impulse[1]) || 0, Number(impulse[2]) || 0);
    body.velocity.x += launch.x;
    body.velocity.y = Math.max(body.velocity.y, launch.y);
    body.velocity.z += launch.z;
    body.grounded = false;
    body.groundedSurface = null;
    body.lastLaunch = {
      surface,
      speed: launch.length(),
      at: performance.now()
    };
  }

  stepPlayer(body, input, dt) {
    const wasGrounded = body.grounded;
    if (wasGrounded) this.applyGroundCarrier(body);
    const previousPosition = body.position.clone();
    const desired = input.move.clone();
    if (desired.lengthSq() > 1) desired.normalize();
    desired.multiplyScalar(WORLD_CONFIG.moveSpeed);
    body.velocity.x = desired.x;
    body.velocity.z = desired.z;
    body.velocity.y += WORLD_CONFIG.gravity * dt;
    if (input.jump && body.grounded) {
      body.velocity.y = WORLD_CONFIG.jumpSpeed;
      body.grounded = false;
      body.groundedSurface = null;
    }

    body.position.addScaledVector(body.velocity, dt);
    body.grounded = false;
    body.groundedSurface = null;
    body.lastLanding = null;

    if (body.position.y <= 0) {
      if (!wasGrounded && body.velocity.y < -0.5) {
        body.lastLanding = { surface: 'floor', speed: Math.abs(body.velocity.y) };
      }
      body.position.y = 0;
      body.velocity.y = 0;
      body.grounded = true;
      body.groundedSurface = 'floor';
    }

    const limit = WORLD_CONFIG.bounds - body.radius;
    body.position.x = clamp(body.position.x, -limit, limit);
    body.position.z = clamp(body.position.z, -limit, limit);
    this.resolveStatic(body, previousPosition, wasGrounded);
  }

  applyGroundCarrier(body) {
    if (!body.groundedSurface || body.groundedSurface === 'floor') return;
    const box = this.staticBoxes.find((entry) => entry.tag === body.groundedSurface);
    if (!box?.delta || box.delta.lengthSq() === 0) return;
    body.position.add(box.delta);
    body.carriedBy = box.tag;
  }

  resolveStatic(body, previousPosition, wasGrounded) {
    for (const box of this.staticBoxes) {
      const onTop = this.tryLandOnBox(body, box, previousPosition, wasGrounded);
      if (onTop) continue;
      if (body.position.y > box.max.y + 0.18) continue;
      if (body.position.y < box.min.y - body.height) continue;
      const closestX = clamp(body.position.x, box.min.x, box.max.x);
      const closestZ = clamp(body.position.z, box.min.z, box.max.z);
      const dx = body.position.x - closestX;
      const dz = body.position.z - closestZ;
      const distSq = dx * dx + dz * dz;
      if (distSq === 0) {
        this.pushOutFromBoxCenter(body, box);
        continue;
      }
      if (distSq >= body.radius * body.radius) continue;
      const dist = Math.sqrt(distSq);
      const push = (body.radius - dist) / dist;
      body.position.x += dx * push;
      body.position.z += dz * push;
    }
  }

  tryLandOnBox(body, box, previousPosition, wasGrounded) {
    const withinX = body.position.x >= box.min.x - body.radius && body.position.x <= box.max.x + body.radius;
    const withinZ = body.position.z >= box.min.z - body.radius && body.position.z <= box.max.z + body.radius;
    if (!withinX || !withinZ) return false;
    const top = box.max.y;
    const wasAboveTop = previousPosition.y >= top - 0.08;
    const canStepUp = wasGrounded && top >= previousPosition.y - 0.05 && top - previousPosition.y <= MAX_STEP_HEIGHT;
    const crossedTop = body.position.y <= top + 0.12;
    const falling = body.velocity.y <= 0;
    if ((!wasAboveTop && !canStepUp) || !crossedTop || !falling) return false;
    if (!wasGrounded && body.velocity.y < -0.5) {
      body.lastLanding = { surface: box.tag, speed: Math.abs(body.velocity.y) };
    }
    body.position.y = top;
    body.velocity.y = 0;
    body.grounded = true;
    body.groundedSurface = box.tag;
    return true;
  }

  pushOutFromBoxCenter(body, box) {
    const left = Math.abs(body.position.x - box.min.x);
    const right = Math.abs(box.max.x - body.position.x);
    const back = Math.abs(body.position.z - box.min.z);
    const front = Math.abs(box.max.z - body.position.z);
    const nearest = Math.min(left, right, back, front);
    if (nearest === left) body.position.x = box.min.x - body.radius;
    else if (nearest === right) body.position.x = box.max.x + body.radius;
    else if (nearest === back) body.position.z = box.min.z - body.radius;
    else body.position.z = box.max.z + body.radius;
  }
}
