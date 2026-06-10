import * as THREE from 'three';

const SAMPLE_DOT_RADIUS = 0.035;
const KEY_RADIUS = 0.085;
const CURSOR_RADIUS = 0.16;
const FLOOR_OFFSET = 0.055;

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
      facing: new THREE.LineBasicMaterial({ color: '#3d405b', transparent: true, opacity: 0.85 })
    };
  }

  setVisible(visible) {
    this.group.visible = Boolean(visible);
  }

  update({ samples = [], keyframes = [], cursor = null, anchor = null } = {}) {
    this.clear();
    this.follow(anchor);
    if (!samples.length) return;

    const points = samples.map((sample) => toVector(sample));
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), this.materials.line);
    line.name = 'MotionPathLine';
    this.group.add(line);

    this.addInstancedDots('MotionPathSamples', points, SAMPLE_DOT_RADIUS, this.materials.sample, 'sphere');
    this.addInstancedDots('MotionPathKeys', keyframes.map((frame) => toVector(frame)), KEY_RADIUS, this.materials.key, 'octahedron');
    this.addFacingTicks(keyframes);
    if (cursor) this.addCursor(toVector(cursor));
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
}

function toVector(point = {}) {
  return new THREE.Vector3(Number(point.x) || 0, Math.max(FLOOR_OFFSET, (Number(point.y) || 0) + FLOOR_OFFSET), Number(point.z) || 0);
}
