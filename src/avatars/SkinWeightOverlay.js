import * as THREE from 'three';

const ZERO_WEIGHT = new THREE.Color('#ff4d6d');
const LOW_WEIGHT = new THREE.Color('#f4a261');
const MID_WEIGHT = new THREE.Color('#e9c46a');
const HIGH_WEIGHT = new THREE.Color('#2a9d8f');

export class SkinWeightOverlay {
  constructor(root) {
    this.root = root;
    this.visible = false;
    this.overlays = [];
    this.stats = emptyStats();
  }

  setVisible(visible) {
    const next = Boolean(visible);
    this.visible = next;
    if (!next) {
      this.clear();
      return this.summary();
    }
    this.rebuild();
    return this.summary();
  }

  rebuild() {
    this.clear();
    const stats = emptyStats();
    this.root.traverse((object) => {
      if (!object.isSkinnedMesh || object.userData?.ignoreBounds) return;
      const geometry = object.geometry;
      const skinWeight = geometry?.getAttribute('skinWeight');
      const position = geometry?.getAttribute('position');
      if (!skinWeight || !position) return;
      const { clone, meshStats } = createOverlayGeometry(geometry);
      const material = new THREE.MeshBasicMaterial({
        name: 'SkinWeightHeatmap',
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
      });
      const overlay = new THREE.SkinnedMesh(clone, material);
      overlay.name = `SkinWeightOverlay:${object.name || 'mesh'}`;
      overlay.renderOrder = 985;
      overlay.frustumCulled = object.frustumCulled;
      overlay.userData.ignoreBounds = true;
      overlay.userData.skinWeightOverlay = true;
      overlay.matrixAutoUpdate = object.matrixAutoUpdate;
      overlay.position.copy(object.position);
      overlay.quaternion.copy(object.quaternion);
      overlay.scale.copy(object.scale);
      overlay.bind(object.skeleton, object.bindMatrix);
      if (object.morphTargetDictionary) overlay.morphTargetDictionary = object.morphTargetDictionary;
      if (object.morphTargetInfluences) overlay.morphTargetInfluences = object.morphTargetInfluences;
      object.parent?.add(overlay);
      this.overlays.push(overlay);
      stats.meshes += 1;
      stats.vertices += meshStats.vertices;
      stats.zeroWeightVertices += meshStats.zeroWeightVertices;
      stats.weakWeightVertices += meshStats.weakWeightVertices;
      stats.maxWeightTotal += meshStats.maxWeightTotal;
    });
    stats.averageMaxWeight = stats.vertices ? Number((stats.maxWeightTotal / stats.vertices).toFixed(3)) : 0;
    stats.visible = this.visible && this.overlays.length > 0;
    stats.helperCount = this.overlays.length;
    this.stats = stats;
    return this.overlays;
  }

  clear() {
    this.overlays.forEach((overlay) => {
      overlay.removeFromParent();
      overlay.geometry?.dispose?.();
      overlay.material?.dispose?.();
    });
    this.overlays = [];
    this.stats = { ...this.stats, visible: false, helperCount: 0 };
  }

  summary() {
    return {
      ...this.stats,
      requested: this.visible,
      visible: this.visible && this.overlays.length > 0,
      helperCount: this.overlays.length,
      mode: 'max-weight-heatmap'
    };
  }

  dispose() {
    this.visible = false;
    this.clear();
  }
}

function createOverlayGeometry(source) {
  const clone = source.clone();
  const skinWeight = clone.getAttribute('skinWeight');
  const position = clone.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const color = new THREE.Color();
  const meshStats = {
    vertices: position.count,
    zeroWeightVertices: 0,
    weakWeightVertices: 0,
    maxWeightTotal: 0
  };
  for (let i = 0; i < position.count; i += 1) {
    let sum = 0;
    let max = 0;
    let influences = 0;
    for (let axis = 0; axis < skinWeight.itemSize; axis += 1) {
      const weight = Math.max(0, Number(skinWeight.getComponent(i, axis)) || 0);
      sum += weight;
      max = Math.max(max, weight);
      if (weight > 0.0001) influences += 1;
    }
    if (sum <= 0.0001 || influences === 0) {
      color.copy(ZERO_WEIGHT);
      meshStats.zeroWeightVertices += 1;
    } else {
      const normalizedMax = Math.min(1, max / sum);
      meshStats.maxWeightTotal += normalizedMax;
      if (normalizedMax < 0.45) meshStats.weakWeightVertices += 1;
      if (normalizedMax < 0.45) color.copy(LOW_WEIGHT).lerp(MID_WEIGHT, normalizedMax / 0.45);
      else color.copy(MID_WEIGHT).lerp(HIGH_WEIGHT, (normalizedMax - 0.45) / 0.55);
    }
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  clone.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return { clone, meshStats };
}

function emptyStats() {
  return {
    requested: false,
    visible: false,
    helperCount: 0,
    meshes: 0,
    vertices: 0,
    zeroWeightVertices: 0,
    weakWeightVertices: 0,
    averageMaxWeight: 0,
    maxWeightTotal: 0,
    mode: 'max-weight-heatmap'
  };
}
