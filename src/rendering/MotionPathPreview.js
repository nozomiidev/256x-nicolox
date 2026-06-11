import * as THREE from 'three';

const SAMPLE_DOT_RADIUS = 0.035;
const KEY_RADIUS = 0.085;
const CURSOR_RADIUS = 0.16;
const FLOOR_OFFSET = 0.055;
const AVATAR_PREVIEW_HEIGHT = 1.45;
const LIMB_SCALE = AVATAR_PREVIEW_HEIGHT / 1.7;

const PREVIEW_RIG = {
  hips: [0, 0.82, 0],
  chest: [0, 1.18, 0],
  neck: [0, 1.34, 0],
  head: [0, 1.5, 0],
  leftShoulder: [-0.24, 1.22, 0],
  rightShoulder: [0.24, 1.22, 0],
  leftHip: [-0.13, 0.82, 0],
  rightHip: [0.13, 0.82, 0],
  upperArm: [0, -0.34, 0],
  lowerArm: [0, -0.31, 0],
  hand: [0, -0.1, 0],
  upperLeg: [0, -0.42, 0],
  lowerLeg: [0, -0.42, 0],
  foot: [0, -0.07, 0.16]
};

export class MotionPathPreview {
  constructor({ renderer }) {
    this.scene = renderer.scene;
    this.group = new THREE.Group();
    this.group.name = 'MotionPathPreview';
    this.group.visible = false;
    this.scene.add(this.group);

    this.tmpMatrix = new THREE.Matrix4();
    this.tmpPosition = new THREE.Vector3();
    this.tmpQuaternion = new THREE.Quaternion();
    this.tmpEuler = new THREE.Euler();

    this.materials = {
      line: new THREE.LineBasicMaterial({ color: '#24786a', transparent: true, opacity: 0.82 }),
      sample: new THREE.MeshBasicMaterial({ color: '#2a9d8f', transparent: true, opacity: 0.72, depthWrite: false }),
      key: new THREE.MeshBasicMaterial({ color: '#f4a261', transparent: true, opacity: 0.95, depthWrite: false }),
      cursor: new THREE.MeshBasicMaterial({ color: '#e76f51', transparent: true, opacity: 0.95, depthWrite: false }),
      facing: new THREE.LineBasicMaterial({ color: '#3d405b', transparent: true, opacity: 0.85 }),
      ghost: new THREE.LineBasicMaterial({ color: '#365d7d', transparent: true, opacity: 0.33, depthWrite: false }),
      ghostKey: new THREE.LineBasicMaterial({ color: '#2a9d8f', transparent: true, opacity: 0.62, depthWrite: false }),
      ghostCursor: new THREE.LineBasicMaterial({ color: '#e76f51', transparent: true, opacity: 0.88, depthWrite: false }),
      ikLine: new THREE.LineBasicMaterial({ color: '#8e44ad', transparent: true, opacity: 0.86, depthWrite: false }),
      ikTarget: new THREE.MeshBasicMaterial({ color: '#b05bd3', transparent: true, opacity: 0.92, depthWrite: false }),
      ikOrigin: new THREE.MeshBasicMaterial({ color: '#f6c453', transparent: true, opacity: 0.95, depthWrite: false })
    };
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
  }

  update({
    samples = [],
    keyframes = [],
    cursor = null,
    anchor = null,
    poseFrames = [],
    cursorFrame = null,
    ikTarget = null,
    showPath = true,
    showPoseGhosts = false
  } = {}) {
    this.clear();
    this.follow(anchor);
    if (showPath && samples.length) {
      const points = samples.map((sample) => toVector(sample));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), this.materials.line);
      line.name = 'MotionPathLine';
      this.group.add(line);

      this.addInstancedDots('MotionPathSamples', points, SAMPLE_DOT_RADIUS, this.materials.sample, 'sphere');
      this.addInstancedDots('MotionPathKeys', keyframes.map((frame) => toVector(frame)), KEY_RADIUS, this.materials.key, 'octahedron');
      this.addFacingTicks(keyframes);
      if (cursor) this.addCursor(toVector(cursor));
    }
    if (showPoseGhosts) this.addPoseGhosts(poseFrames, cursorFrame);
    if (ikTarget) this.addIKTarget(ikTarget);
  }

  follow(anchor) {
    if (!anchor) return;
    anchor.updateMatrixWorld(true);
    anchor.getWorldPosition(this.group.position);
    anchor.getWorldQuaternion(this.tmpQuaternion);
    this.tmpEuler.setFromQuaternion(this.tmpQuaternion, 'YXZ');
    this.group.rotation.set(0, this.tmpEuler.y, 0);
  }

  clear() {
    for (const child of [...this.group.children]) {
      this.group.remove(child);
      child.geometry?.dispose?.();
    }
  }

  addInstancedDots(name, points, radius, material, shape) {
    if (!points.length) return;
    const geometry =
      shape === 'octahedron' ? new THREE.OctahedronGeometry(radius, 0) : new THREE.SphereGeometry(radius, 8, 6);
    const dots = new THREE.InstancedMesh(geometry, material, points.length);
    dots.name = name;
    points.forEach((point, index) => {
      this.tmpMatrix.makeTranslation(point.x, point.y, point.z);
      dots.setMatrixAt(index, this.tmpMatrix);
    });
    dots.instanceMatrix.needsUpdate = true;
    this.group.add(dots);
  }

  addFacingTicks(keyframes) {
    if (!keyframes.length) return;
    const points = [];
    for (const frame of keyframes) {
      const start = toVector(frame);
      const yaw = Number(frame.rotY) || 0;
      const end = start.clone().add(new THREE.Vector3(Math.sin(yaw) * 0.24, 0.035, Math.cos(yaw) * 0.24));
      points.push(start, end);
    }
    const ticks = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), this.materials.facing);
    ticks.name = 'MotionPathFacingTicks';
    this.group.add(ticks);
  }

  addCursor(point) {
    const cursor = new THREE.Mesh(new THREE.TorusGeometry(CURSOR_RADIUS, 0.012, 6, 28), this.materials.cursor);
    cursor.name = 'MotionPathCursor';
    cursor.rotation.x = Math.PI / 2;
    cursor.position.copy(point);
    this.group.add(cursor);
  }

  addPoseGhosts(frames = [], cursorFrame = null) {
    const keyFrames = frames.slice(0, 16);
    if (keyFrames.length) this.addPoseGhostLines('MotionPoseGhostKeys', keyFrames, this.materials.ghostKey);
    if (cursorFrame) this.addPoseGhostLines('MotionPoseGhostCursor', [cursorFrame], this.materials.ghostCursor);
  }

  addPoseGhostLines(name, frames, material) {
    const points = frames.flatMap((frame) => buildPoseSegments(frame));
    if (!points.length) return;
    const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), material);
    lines.name = name;
    lines.frustumCulled = false;
    this.group.add(lines);
  }

  addIKTarget(target = {}) {
    const points = ikTargetPoints(target);
    const line = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([points.origin, points.target]), this.materials.ikLine);
    line.name = 'MotionIKTargetLine';
    line.frustumCulled = false;
    this.group.add(line);

    const origin = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), this.materials.ikOrigin);
    origin.name = 'MotionIKTargetOrigin';
    origin.position.copy(points.origin);
    origin.frustumCulled = false;
    this.group.add(origin);

    const marker = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), this.materials.ikTarget);
    marker.name = 'MotionIKTarget';
    marker.position.copy(points.target);
    marker.frustumCulled = false;
    this.group.add(marker);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.01, 6, 28), this.materials.ikTarget);
    ring.name = 'MotionIKTargetRing';
    ring.position.copy(points.target);
    ring.rotation.x = Math.PI / 2;
    ring.frustumCulled = false;
    this.group.add(ring);
  }

  summary() {
    if (!this.group.visible) return { label: 'hidden', visible: false, children: 0, poseGhostSegments: 0, ikTarget: false };
    let hasPath = false;
    let hasIKTarget = false;
    let poseGhostSegments = 0;
    for (const child of this.group.children) {
      if (child.name.startsWith('MotionPath')) hasPath = true;
      if (child.name.startsWith('MotionIKTarget')) hasIKTarget = true;
      if (child.name.startsWith('MotionPoseGhost')) {
        poseGhostSegments += Math.round((child.geometry?.attributes?.position?.count || 0) / 2);
      }
    }
    const parts = [];
    if (hasPath) parts.push('path');
    if (poseGhostSegments) parts.push(`${poseGhostSegments} pose segments`);
    if (hasIKTarget) parts.push('ik target');
    return {
      label: parts.length ? parts.join(' + ') : 'empty',
      visible: true,
      children: this.group.children.length,
      poseGhostSegments,
      ikTarget: hasIKTarget
    };
  }
}

function toVector(point = {}) {
  return new THREE.Vector3(Number(point.x) || 0, Math.max(FLOOR_OFFSET, (Number(point.y) || 0) + FLOOR_OFFSET), Number(point.z) || 0);
}

function buildPoseSegments(frame = {}) {
  const root = frame.root || {};
  const pose = frame.pose || {};
  const rootPosition = new THREE.Vector3(Number(root.x) || 0, Number(root.y) || 0, Number(root.z) || 0);
  const rootRotation = new THREE.Quaternion().setFromEuler(
    new THREE.Euler(Number(root.rotX) || 0, Number(root.rotY) || 0, Number(root.rotZ) || 0, 'YXZ')
  );
  const scale = Math.max(0.25, Math.min(2, Number(root.scale) || 1)) * LIMB_SCALE;
  const transform = (vector) => vector.clone().multiplyScalar(scale).applyQuaternion(rootRotation).add(rootPosition);
  const joint = (key) => transform(vectorFrom(PREVIEW_RIG[key]));
  const limb = (start, vectorKey, poseKey) => {
    const rotation = rotationFor(pose[poseKey]);
    return start.clone().add(vectorFrom(PREVIEW_RIG[vectorKey]).multiplyScalar(scale).applyQuaternion(rotation).applyQuaternion(rootRotation));
  };

  const hips = joint('hips');
  const chestBase = joint('chest');
  const chest = chestBase.clone().add(new THREE.Vector3(0, 0.08 * (pose.spine?.x || 0), 0));
  const neck = joint('neck');
  const head = joint('head').add(new THREE.Vector3(0.05 * (pose.head?.y || 0), 0, 0.04 * (pose.head?.x || 0)));
  const leftShoulder = joint('leftShoulder');
  const rightShoulder = joint('rightShoulder');
  const leftHip = joint('leftHip');
  const rightHip = joint('rightHip');

  const leftElbow = limb(leftShoulder, 'upperArm', 'leftUpperArm');
  const leftHandBase = limb(leftElbow, 'lowerArm', 'leftLowerArm');
  const leftHand = limb(leftHandBase, 'hand', 'leftHand');
  const rightElbow = limb(rightShoulder, 'upperArm', 'rightUpperArm');
  const rightHandBase = limb(rightElbow, 'lowerArm', 'rightLowerArm');
  const rightHand = limb(rightHandBase, 'hand', 'rightHand');

  const leftKnee = limb(leftHip, 'upperLeg', 'leftUpperLeg');
  const leftAnkle = limb(leftKnee, 'lowerLeg', 'leftLowerLeg');
  const leftFoot = limb(leftAnkle, 'foot', 'leftFoot');
  const rightKnee = limb(rightHip, 'upperLeg', 'rightUpperLeg');
  const rightAnkle = limb(rightKnee, 'lowerLeg', 'rightLowerLeg');
  const rightFoot = limb(rightAnkle, 'foot', 'rightFoot');

  return [
    hips,
    chest,
    chest,
    neck,
    neck,
    head,
    leftShoulder,
    rightShoulder,
    leftHip,
    rightHip,
    leftShoulder,
    leftElbow,
    leftElbow,
    leftHandBase,
    leftHandBase,
    leftHand,
    rightShoulder,
    rightElbow,
    rightElbow,
    rightHandBase,
    rightHandBase,
    rightHand,
    leftHip,
    leftKnee,
    leftKnee,
    leftAnkle,
    leftAnkle,
    leftFoot,
    rightHip,
    rightKnee,
    rightKnee,
    rightAnkle,
    rightAnkle,
    rightFoot
  ];
}

function vectorFrom(value) {
  return new THREE.Vector3(value[0], value[1], value[2]);
}

function rotationFor(rotation = {}) {
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(Number(rotation.x) || 0, Number(rotation.y) || 0, Number(rotation.z) || 0, 'XYZ')
  );
}

function ikTargetPoints(target = {}) {
  const limb = String(target.limb || 'rightArm');
  const isLeft = limb.startsWith('left');
  const isLeg = limb.endsWith('Leg');
  const reach = clamp(Number(target.reach), 0.75, 0, 1);
  const height = clamp(Number(target.height), 0, -1, 1);
  const side = clamp(Number(target.side), 0, -1, 1);
  const origin = vectorFrom(ikOriginFor(limb));
  const sideBase = isLeft ? -1 : 1;
  const targetPoint = origin.clone();
  targetPoint.x += side * 0.42 + sideBase * reach * (isLeg ? 0.04 : 0.1);
  targetPoint.y += isLeg ? -0.28 + height * 0.48 : height * 0.45;
  targetPoint.z += reach * (isLeg ? 0.58 : 0.74) + (isLeg ? -0.1 : 0.1);
  return { origin, target: targetPoint };
}

function ikOriginFor(limb) {
  if (limb === 'leftArm') return PREVIEW_RIG.leftShoulder;
  if (limb === 'rightLeg') return PREVIEW_RIG.rightHip;
  if (limb === 'leftLeg') return PREVIEW_RIG.leftHip;
  return PREVIEW_RIG.rightShoulder;
}

function clamp(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
