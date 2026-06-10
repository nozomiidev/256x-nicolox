import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { PERFORMANCE_BUDGET } from '../config/constants.js';

export class AssetLoader {
  constructor({ registry, bus, store }) {
    this.registry = registry;
    this.bus = bus;
    this.store = store;
    this.manager = new THREE.LoadingManager();
    this.gltfLoader = new GLTFLoader(this.manager);
    this.gltfLoader.register((parser) => new VRMLoaderPlugin(parser));
    this.fbxLoader = new FBXLoader(this.manager);
    this.cache = new Map();

    this.manager.onError = (url) => {
      this.pushError(`Asset failed: ${url}`);
    };
  }

  async loadModel(asset) {
    if (!asset?.url) throw new Error(`Asset has no URL: ${asset?.id || 'unknown'}`);
    const url = this.registry.resolve(asset.url);
    if (this.cache.has(url)) return this.cloneLoaded(this.cache.get(url), asset);
    this.pushLoading(asset.id);
    try {
      const loaded = await this.loadByFormat(asset, url);
      this.prepareScene(loaded.scene);
      this.cache.set(url, loaded);
      return this.cloneLoaded(loaded, asset);
    } finally {
      this.popLoading(asset.id);
    }
  }

  async loadLocalFile(file) {
    if (file.size > PERFORMANCE_BUDGET.maxLocalAssetBytes) {
      throw new Error(`File is larger than ${Math.round(PERFORMANCE_BUDGET.maxLocalAssetBytes / 1024 / 1024)}MB`);
    }
    if (!/\.(glb|gltf|vrm|fbx)$/i.test(file.name)) {
      throw new Error('Only GLB, glTF, VRM, and FBX are accepted at runtime.');
    }
    const url = URL.createObjectURL(file);
    return this.registry.registerTemporaryAvatar(file, url);
  }

  async loadByFormat(asset, url) {
    if (asset.format === 'fbx' || /\.fbx($|\?)/i.test(url)) {
      const scene = await this.loadFbx(url);
      return { scene, animations: scene.animations || [], sourceType: 'fbx' };
    }
    const gltf = await this.loadGltf(url);
    if (gltf.userData?.vrm) {
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons?.(gltf.scene);
    }
    return { gltf, scene: gltf.scene, animations: gltf.animations || [], sourceType: 'gltf' };
  }

  loadGltf(url) {
    return new Promise((resolve, reject) => {
      this.gltfLoader.load(url, resolve, undefined, reject);
    });
  }

  loadFbx(url) {
    return new Promise((resolve, reject) => {
      this.fbxLoader.load(url, resolve, undefined, reject);
    });
  }

  cloneLoaded(loaded, asset) {
    const scene = cloneSkeleton(loaded.scene);
    scene.userData.asset = asset;
    this.prepareScene(scene);
    return { scene, animations: loaded.animations || [], asset };
  }

  prepareScene(scene) {
    scene.traverse((object) => {
      object.frustumCulled = true;
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.filter(Boolean).forEach((material) => repairMaterial(material));
      }
    });
  }

  countTriangles(scene) {
    let triangles = 0;
    scene.traverse((object) => {
      if (!object.isMesh || !object.geometry) return;
      const geometry = object.geometry;
      const index = geometry.getIndex();
      triangles += index ? index.count / 3 : (geometry.getAttribute('position')?.count || 0) / 3;
    });
    return Math.round(triangles);
  }

  pushLoading(id) {
    this.store.set((state) => ({
      ...state,
      assets: { ...state.assets, loading: [...new Set([...state.assets.loading, id])] }
    }));
  }

  popLoading(id) {
    this.store.set((state) => ({
      ...state,
      assets: { ...state.assets, loading: state.assets.loading.filter((item) => item !== id) }
    }));
  }

  pushError(message) {
    this.store.set((state) => ({
      ...state,
      assets: { ...state.assets, errors: [...state.assets.errors.slice(-4), message] }
    }));
    this.bus.emit('ui:toast', { tone: 'bad', message });
  }
}

function repairMaterial(material) {
  material.flatShading = true;
  material.roughness = Number.isFinite(material.roughness) ? Math.max(0.45, material.roughness) : 0.86;
  if (material.transparent) material.depthWrite = false;
  for (const key of ['map', 'emissiveMap']) {
    if (material[key]) {
      material[key].colorSpace = THREE.SRGBColorSpace;
      repairTexture(material[key]);
    }
  }
  for (const key of ['alphaMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) {
    if (material[key]) repairTexture(material[key]);
  }
  material.needsUpdate = true;
}

function repairTexture(texture) {
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestMipmapNearestFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
}
