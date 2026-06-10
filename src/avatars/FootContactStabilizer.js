import * as THREE from 'three';

const TMP_BOUNDS = new THREE.Box3();
const TMP_MESH_BOUNDS = new THREE.Box3();
const TMP_SIZE = new THREE.Vector3();

export class FootContactStabilizer {
  constructor({ root, visual, scene, floorClearance = 0.006, deadZone = 0.012, maxPushUp = 0.22 } = {}) {
    this.root = root;
    this.visual = visual;
    this.scene = scene;
    this.floorClearance = floorClearance;
    this.deadZone = deadZone;
    this.maxPushUp = maxPushUp;
    this.offset = 0;
    this.last = {
      sampled: false,
      grounded: true,
      minY: 0,
      target: 0,
      offset: 0,
      meshHeight: 0
    };
  }

  update(dt, locomotion = {}) {
    if (!this.root || !this.visual || !this.scene) return this.summary();
    const grounded = locomotion?.grounded !== false;
    if (!grounded) {
      this.offset = damp(this.offset, 0, dt, 10);
      this.visual.position.y += this.offset;
      this.last = { ...this.last, grounded: false, target: 0, offset: this.offset };
      return this.summary();
    }

    this.root.updateMatrixWorld(true);
    const bounds = computeRenderableWorldBounds(this.scene);
    if (!bounds) {
      this.offset = 0;
      this.last = { ...this.last, sampled: false, grounded: true, target: 0, offset: 0 };
      return this.summary();
    }

    const minY = bounds.min.y;
    const groundY = this.root.position.y + this.floorClearance;
    const penetration = groundY - minY;
    const target = penetration > this.deadZone ? Math.min(this.maxPushUp, penetration) : 0;
    this.offset = damp(this.offset, target, dt, target > this.offset ? 22 : 12);
    this.visual.position.y += this.offset;
    this.last = {
      sampled: true,
      grounded: true,
      minY,
      target,
      offset: this.offset,
      meshHeight: bounds.getSize(TMP_SIZE).y
    };
    return this.summary();
  }

  summary() {
    return {
      ...this.last,
      active: Math.abs(this.offset) > 0.001,
      maxPushUp: this.maxPushUp,
      floorClearance: this.floorClearance
    };
  }
}

export function computeRenderableWorldBounds(root) {
  let hasMesh = false;
  TMP_BOUNDS.makeEmpty();
  root.updateMatrixWorld(true);
  root.traverse((object) => {
    if (!object.isMesh || !object.geometry || isIgnoredForBounds(object)) return;
    const geometry = object.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox) return;
    TMP_MESH_BOUNDS.copy(geometry.boundingBox).applyMatrix4(object.matrixWorld);
    TMP_BOUNDS.union(TMP_MESH_BOUNDS);
    hasMesh = true;
  });
  if (!hasMesh || !Number.isFinite(TMP_BOUNDS.min.y) || !Number.isFinite(TMP_BOUNDS.max.y)) return null;
  return TMP_BOUNDS.clone();
}

function isIgnoredForBounds(object) {
  let current = object;
  while (current) {
    if (current.userData?.ignoreBounds) return true;
    current = current.parent;
  }
  return false;
}

function damp(current, target, dt, stiffness) {
  const amount = 1 - Math.exp(-Math.max(0, dt) * stiffness);
  return current + (target - current) * amount;
}
