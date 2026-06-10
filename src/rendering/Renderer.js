import * as THREE from 'three';
import { RENDER_PROFILES, WORLD_CONFIG } from '../config/constants.js';

export class Renderer {
  constructor({ canvas, bus, store }) {
    this.canvas = canvas;
    this.bus = bus;
    this.store = store;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#94d2bd');
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 120);
    this.camera.position.set(0, 3.2, 6);
    this.clock = new THREE.Clock();
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.interactables = new Map();
    this.qualityProfileId = 'balanced';
    this.qualityProfile = RENDER_PROFILES.balanced;
  }

  init() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.qualityProfile.pixelRatioCap));
    this.renderer.shadowMap.enabled = this.qualityProfile.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.addLights();
    this.addGround();
    this.addBounds();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.canvas.addEventListener('pointerdown', (event) => this.handlePointer(event));
  }

  addLights() {
    const hemi = new THREE.HemisphereLight('#f7fff7', '#40514e', 2.1);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#fff7d6', 2.4);
    this.sun = sun;
    sun.position.set(-5, 9, 5);
    sun.castShadow = this.qualityProfile.shadows;
    sun.shadow.mapSize.set(this.qualityProfile.shadowMapSize, this.qualityProfile.shadowMapSize);
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    this.scene.add(sun);
  }

  addGround() {
    const size = WORLD_CONFIG.bounds * 2;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(size, size, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#d8e2dc', roughness: 0.9, metalness: 0 })
    );
    ground.name = 'PlazaFloor';
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const grid = new THREE.GridHelper(size, size, '#52796f', '#cad2c5');
    grid.name = 'PlazaGrid';
    grid.position.y = 0.012;
    this.scene.add(grid);

    const plaza = new THREE.Group();
    plaza.name = 'PlazaBlocks';
    const palette = ['#e9c46a', '#e76f51', '#2a9d8f', '#3d405b'];
    for (let i = 0; i < 16; i += 1) {
      const block = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.18, 0.9),
        new THREE.MeshStandardMaterial({ color: palette[i % palette.length], roughness: 0.8 })
      );
      block.position.set((i % 4) * 1.1 - 1.7, 0.09, Math.floor(i / 4) * 1.1 - 7.4);
      block.receiveShadow = true;
      block.castShadow = true;
      plaza.add(block);
    }
    this.scene.add(plaza);
  }

  addBounds() {
    const material = new THREE.MeshStandardMaterial({
      color: '#6c757d',
      roughness: 0.75,
      transparent: true,
      opacity: 0.28
    });
    const limit = WORLD_CONFIG.bounds;
    const walls = [
      [0, 0.5, -limit, limit * 2, 1, 0.16],
      [0, 0.5, limit, limit * 2, 1, 0.16],
      [-limit, 0.5, 0, 0.16, 1, limit * 2],
      [limit, 0.5, 0, 0.16, 1, limit * 2]
    ];
    walls.forEach(([x, y, z, sx, sy, sz]) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
      wall.position.set(x, y, z);
      wall.receiveShadow = true;
      wall.userData.isBoundary = true;
      this.scene.add(wall);
    });
  }

  add(object) {
    this.applyObjectQuality(object);
    this.scene.add(object);
  }

  remove(object) {
    this.scene.remove(object);
  }

  setQualityProfile(profileId = 'balanced') {
    const profile = RENDER_PROFILES[profileId] || RENDER_PROFILES.balanced;
    this.qualityProfileId = RENDER_PROFILES[profileId] ? profileId : 'balanced';
    this.qualityProfile = profile;
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatioCap));
      this.renderer.shadowMap.enabled = profile.shadows;
      this.resize();
    }
    if (this.sun) {
      this.sun.castShadow = profile.shadows;
      this.sun.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    }
    this.scene.traverse((object) => this.applyObjectQuality(object));
    return this.qualityProfileId;
  }

  applyObjectQuality(object) {
    object.traverse?.((child) => {
      if (!child.isMesh) return;
      child.castShadow = this.qualityProfile.shadows;
      child.receiveShadow = this.qualityProfile.shadows || child.name === 'PlazaFloor';
    });
  }

  registerInteractable(object, data) {
    object.userData.interaction = data;
    this.interactables.set(object.uuid, object);
  }

  unregisterInteractable(object) {
    this.interactables.delete(object.uuid);
  }

  handlePointer(event) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects([...this.interactables.values()], true);
    const hit = hits.find((item) => item.object.userData.interaction || item.object.parent?.userData.interaction);
    if (!hit) return;
    const object = hit.object.userData.interaction ? hit.object : hit.object.parent;
    this.bus.emit('world:click', { object, interaction: object.userData.interaction, point: hit.point });
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  frameInfo() {
    const info = this.renderer.info;
    return {
      triangles: info.render.triangles,
      drawCalls: info.render.calls,
      quality: this.qualityProfileId
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
