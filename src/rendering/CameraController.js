import * as THREE from 'three';
import { clamp } from '../utils/throttle.js';

export class CameraController {
  constructor({ renderer }) {
    this.renderer = renderer;
    this.camera = renderer.camera;
    this.target = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0.46;
    this.distance = 6.4;
    this.dragging = false;
    this.last = { x: 0, y: 0 };
  }

  init() {
    const canvas = this.renderer.canvas;
    canvas.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.target.closest?.('button,input,textarea,select')) return;
      this.dragging = true;
      this.last.x = event.clientX;
      this.last.y = event.clientY;
      canvas.setPointerCapture?.(event.pointerId);
    });
    canvas.addEventListener('pointermove', (event) => {
      if (!this.dragging) return;
      const dx = event.clientX - this.last.x;
      const dy = event.clientY - this.last.y;
      this.last.x = event.clientX;
      this.last.y = event.clientY;
      this.yaw -= dx * 0.006;
      this.pitch = clamp(this.pitch + dy * 0.004, -0.1, 1.05);
    });
    canvas.addEventListener('pointerup', () => {
      this.dragging = false;
    });
    canvas.addEventListener('wheel', (event) => {
      this.distance = clamp(this.distance + Math.sign(event.deltaY) * 0.55, 3.5, 10);
    });
  }

  update(followObject, dt) {
    const desiredTarget = followObject
      ? followObject.position.clone().add(new THREE.Vector3(0, 1.05, 0))
      : new THREE.Vector3(0, 1, 0);
    this.target.lerp(desiredTarget, 1 - Math.pow(0.001, dt));
    const offset = new THREE.Vector3(
      Math.sin(this.yaw) * Math.cos(this.pitch) * this.distance,
      Math.sin(this.pitch) * this.distance + 1.4,
      Math.cos(this.yaw) * Math.cos(this.pitch) * this.distance
    );
    this.camera.position.copy(this.target).add(offset);
    this.camera.lookAt(this.target);
  }

  movementBasis() {
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    forward.y = 0;
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    return { forward, right };
  }
}
