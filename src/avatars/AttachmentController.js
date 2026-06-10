import * as THREE from 'three';

export const HELD_ITEMS = [
  { id: 'none', label: 'Empty hands' },
  { id: 'coin', label: 'Coin' },
  { id: 'wand', label: 'Spark wand' },
  { id: 'tile', label: 'Nicolox tile' },
  { id: 'brush', label: 'Rig brush' }
];

const ITEM_IDS = new Set(HELD_ITEMS.map((item) => item.id));

export function normalizeHeldItemId(id) {
  return ITEM_IDS.has(id) ? id : 'none';
}

export class AttachmentController {
  constructor({ visual, rig }) {
    this.visual = visual;
    this.rig = rig;
    this.itemId = 'none';
    this.object = null;
    this.spin = 0;
  }

  set(itemId) {
    const next = normalizeHeldItemId(itemId);
    if (next === this.itemId) return this.itemId;
    this.clear();
    this.itemId = next;
    if (next === 'none') return this.itemId;
    this.object = createHeldObject(next);
    markAttachmentOutOfBounds(this.object);
    const anchor = this.rig.bone('rightHand') || this.rig.bone('leftHand') || this.rig.bone('spine') || this.visual;
    anchor.add(this.object);
    if (anchor === this.visual) {
      this.object.position.set(0.42, 0.92, -0.18);
      this.object.rotation.set(0.2, -0.25, -0.25);
    } else {
      this.object.position.set(0.02, 0.03, 0.01);
      this.object.rotation.set(0.2, 0.6, 1.35);
    }
    return this.itemId;
  }

  update(dt) {
    if (!this.object) return;
    this.spin += dt;
    const payload = this.object.userData.payload;
    if (payload === 'coin') this.object.rotation.y += dt * 3.6;
    if (payload === 'wand') this.object.children[1].rotation.y = this.spin * 2.8;
    if (payload === 'tile') this.object.rotation.z = Math.sin(this.spin * 3) * 0.12;
  }

  clear() {
    if (!this.object) return;
    this.object.removeFromParent();
    this.object.traverse((child) => {
      child.geometry?.dispose?.();
      if (Array.isArray(child.material)) child.material.forEach((material) => material.dispose?.());
      else child.material?.dispose?.();
    });
    this.object = null;
  }

  dispose() {
    this.clear();
  }
}

function createHeldObject(itemId) {
  if (itemId === 'coin') return createCoin();
  if (itemId === 'wand') return createWand();
  if (itemId === 'tile') return createTile();
  if (itemId === 'brush') return createBrush();
  return new THREE.Group();
}

function createCoin() {
  const coin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.018, 14),
    new THREE.MeshStandardMaterial({ color: '#f4d35e', emissive: '#8a6f00', emissiveIntensity: 0.18, roughness: 0.45 })
  );
  coin.rotation.x = Math.PI / 2;
  coin.userData.payload = 'coin';
  coin.castShadow = true;
  return coin;
}

function createWand() {
  const group = new THREE.Group();
  group.userData.payload = 'wand';
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.024, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: '#2f3e46', roughness: 0.62 })
  );
  const star = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.07, 0),
    new THREE.MeshStandardMaterial({ color: '#48cae4', emissive: '#168aad', emissiveIntensity: 0.8, roughness: 0.35 })
  );
  handle.rotation.z = Math.PI / 2;
  star.position.x = 0.24;
  group.add(handle, star);
  return group;
}

function createTile() {
  const tile = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.18, 0.035),
    new THREE.MeshStandardMaterial({ color: '#e76f51', roughness: 0.78 })
  );
  tile.userData.payload = 'tile';
  tile.castShadow = true;
  return tile;
}

function createBrush() {
  const group = new THREE.Group();
  group.userData.payload = 'brush';
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, 0.36, 8),
    new THREE.MeshStandardMaterial({ color: '#6d4c41', roughness: 0.72 })
  );
  const bristles = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.09, 0.035),
    new THREE.MeshStandardMaterial({ color: '#f7ede2', roughness: 0.9 })
  );
  handle.rotation.z = Math.PI / 2;
  bristles.position.x = 0.21;
  group.add(handle, bristles);
  return group;
}

function markAttachmentOutOfBounds(object) {
  object.traverse((child) => {
    child.userData.ignoreBounds = true;
  });
}
