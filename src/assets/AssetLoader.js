import * as THREE from 'three';
import { strFromU8, unzipSync } from 'fflate';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { PERFORMANCE_BUDGET } from '../config/constants.js';

const MODEL_EXTENSIONS = ['vrm', 'glb', 'gltf', 'fbx'];
const MODEL_FILE_RE = /\.(vrm|glb|gltf|fbx)$/i;
const ZIP_FILE_RE = /\.zip$/i;
const MODEL_PRIORITY = { vrm: 5, glb: 4, gltf: 3, fbx: 2 };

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
    this.localResourceUrls = new Map();
    this.localResourceBasenames = new Map();
    this.manager.setURLModifier((url) => this.resolveLocalResource(url));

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
    if (ZIP_FILE_RE.test(file.name)) {
      return this.loadLocalZip(file);
    }
    if (!MODEL_FILE_RE.test(file.name)) {
      throw new Error('Only GLB, glTF, VRM, FBX, and ZIP packs are accepted at runtime.');
    }
    const url = URL.createObjectURL(file);
    return this.registry.registerTemporaryAvatar(file, url);
  }

  async loadLocalZip(file) {
    const pack = await this.createLocalZipModelPack(file);
    this.registerLocalResources(pack.objectUrls);
    const zipBase = file.name.replace(/\.zip$/i, '');
    return this.registry.registerTemporaryAvatar(pack.modelFile, pack.modelUrl, {
      name: `${zipBase} / ${pack.modelFile.name.replace(MODEL_FILE_RE, '')}`,
      format: pack.format,
      source: `local-zip:${file.name}`,
      tags: ['zip-import'],
      files: pack.entries.map(([path]) => path).slice(0, 40),
      conversionNotes: `Loaded ${pack.modelPath} from local ZIP. Relative glTF resources are patched to object URLs; FBX textures are resolved by zip path/basename during this browser session.`
    });
  }

  async loadLocalModelAsset(file) {
    if (file.size > PERFORMANCE_BUDGET.maxLocalAssetBytes) {
      throw new Error(`File is larger than ${Math.round(PERFORMANCE_BUDGET.maxLocalAssetBytes / 1024 / 1024)}MB`);
    }
    if (ZIP_FILE_RE.test(file.name)) {
      const pack = await this.createLocalZipModelPack(file);
      this.registerLocalResources(pack.objectUrls);
      try {
        const loaded = await this.loadByFormat({ id: `local-animation-${pack.modelFile.name}`, format: pack.format }, pack.modelUrl);
        this.prepareScene(loaded.scene);
        return {
          ...loaded,
          sourceName: file.name,
          modelPath: pack.modelPath,
          format: pack.format,
          files: pack.entries.map(([path]) => path),
          cleanup: () => {
            this.unregisterLocalResources(pack.objectUrls);
            pack.cleanup();
          }
        };
      } catch (error) {
        this.unregisterLocalResources(pack.objectUrls);
        pack.cleanup();
        throw error;
      }
    }
    if (!MODEL_FILE_RE.test(file.name)) {
      throw new Error('Only GLB, glTF, VRM, FBX, and ZIP packs are accepted at runtime.');
    }
    const url = URL.createObjectURL(file);
    const format = extensionOf(file.name);
    try {
      const loaded = await this.loadByFormat({ id: `local-animation-${file.name}`, format }, url);
      this.prepareScene(loaded.scene);
      return {
        ...loaded,
        sourceName: file.name,
        modelPath: file.name,
        format,
        files: [file.name],
        cleanup: () => URL.revokeObjectURL(url)
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  async createLocalZipModelPack(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const entries = Object.entries(unzipSync(bytes)).filter(([path]) => !isIgnoredZipEntry(path));
    if (!entries.length) throw new Error('ZIP contains no usable files.');
    if (entries.length > PERFORMANCE_BUDGET.maxLocalZipEntries) {
      throw new Error(`ZIP has too many files (${entries.length}/${PERFORMANCE_BUDGET.maxLocalZipEntries}).`);
    }
    const extractedBytes = entries.reduce((total, [, data]) => total + data.byteLength, 0);
    if (extractedBytes > PERFORMANCE_BUDGET.maxLocalZipExtractedBytes) {
      throw new Error(`ZIP expands over ${Math.round(PERFORMANCE_BUDGET.maxLocalZipExtractedBytes / 1024 / 1024)}MB.`);
    }

    const modelEntry = chooseZipModel(entries);
    if (!modelEntry) throw new Error(`ZIP must contain one of: ${MODEL_EXTENSIONS.join(', ')}.`);
    const [modelPath, modelBytes] = modelEntry;
    const objectUrls = createZipObjectUrls(entries);
    let modelUrl = objectUrls.get(normalizeZipPath(modelPath));
    const format = extensionOf(modelPath);
    if (format === 'gltf') modelUrl = createPatchedGltfUrl(modelPath, modelBytes, objectUrls);
    const modelFile = new File([modelBytes], basename(modelPath), { type: mimeForPath(modelPath) });
    return {
      modelPath,
      modelFile,
      modelUrl,
      format,
      entries,
      objectUrls,
      cleanup: () => revokeZipObjectUrls(objectUrls, modelUrl)
    };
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

  registerLocalResources(objectUrls) {
    objectUrls.forEach((url, path) => {
      const normalized = normalizeZipPath(path);
      this.localResourceUrls.set(normalized, url);
      this.localResourceUrls.set(normalized.toLowerCase(), url);
      this.localResourceBasenames.set(basename(normalized).toLowerCase(), url);
    });
  }

  unregisterLocalResources(objectUrls) {
    objectUrls.forEach((url, path) => {
      const normalized = normalizeZipPath(path);
      for (const key of [normalized, normalized.toLowerCase()]) {
        if (this.localResourceUrls.get(key) === url) this.localResourceUrls.delete(key);
      }
      const base = basename(normalized).toLowerCase();
      if (this.localResourceBasenames.get(base) === url) this.localResourceBasenames.delete(base);
    });
  }

  resolveLocalResource(url) {
    if (!url || /^(data:|https?:)/i.test(url)) return url;
    const clean = normalizeZipPath(decodeURIComponent(String(url).split(/[?#]/)[0]));
    const mapped = this.localResourceUrls.get(clean) || this.localResourceUrls.get(clean.toLowerCase()) || this.localResourceBasenames.get(basename(clean).toLowerCase());
    return mapped || url;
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

function chooseZipModel(entries) {
  return entries
    .filter(([path]) => MODEL_FILE_RE.test(path))
    .sort(([a], [b]) => {
      const scoreA = zipModelScore(a);
      const scoreB = zipModelScore(b);
      if (scoreA !== scoreB) return scoreB - scoreA;
      return a.length - b.length;
    })[0];
}

function zipModelScore(path) {
  const normalized = normalizeZipPath(path).toLowerCase();
  const ext = extensionOf(normalized);
  let score = MODEL_PRIORITY[ext] || 0;
  if (/avatar|model|vrm|fbx|character|body|setup|prefab/.test(normalized)) score += 0.5;
  if (/sample|preview|thumbnail|license|readme/.test(normalized)) score -= 0.25;
  return score;
}

function createZipObjectUrls(entries) {
  const urls = new Map();
  for (const [path, data] of entries) {
    const normalized = normalizeZipPath(path);
    urls.set(normalized, URL.createObjectURL(new Blob([data], { type: mimeForPath(normalized) })));
  }
  return urls;
}

function createPatchedGltfUrl(modelPath, modelBytes, objectUrls) {
  const baseDir = dirname(modelPath);
  const json = JSON.parse(strFromU8(modelBytes));
  for (const item of json.buffers || []) {
    if (item.uri && isRelativeUri(item.uri)) item.uri = objectUrls.get(resolveZipRelative(baseDir, item.uri)) || item.uri;
  }
  for (const item of json.images || []) {
    if (item.uri && isRelativeUri(item.uri)) item.uri = objectUrls.get(resolveZipRelative(baseDir, item.uri)) || item.uri;
  }
  return URL.createObjectURL(new Blob([JSON.stringify(json)], { type: 'model/gltf+json' }));
}

function revokeZipObjectUrls(objectUrls, extraUrl = null) {
  const values = new Set(objectUrls.values());
  values.forEach((url) => URL.revokeObjectURL(url));
  if (extraUrl && !values.has(extraUrl)) URL.revokeObjectURL(extraUrl);
}

function isRelativeUri(uri) {
  return !/^(data:|blob:|https?:)/i.test(uri);
}

function resolveZipRelative(baseDir, uri) {
  const stack = normalizeZipPath(`${baseDir}/${uri}`).split('/');
  const resolved = [];
  for (const part of stack) {
    if (!part || part === '.') continue;
    if (part === '..') resolved.pop();
    else resolved.push(part);
  }
  return resolved.join('/');
}

function isIgnoredZipEntry(path) {
  const normalized = normalizeZipPath(path);
  return !normalized || normalized.endsWith('/') || normalized.includes('__MACOSX/') || basename(normalized).startsWith('._');
}

function normalizeZipPath(path) {
  return String(path || '').replace(/\\/g, '/').replace(/^\/+/, '');
}

function basename(path) {
  return normalizeZipPath(path).split('/').filter(Boolean).pop() || 'asset';
}

function dirname(path) {
  const parts = normalizeZipPath(path).split('/');
  parts.pop();
  return parts.join('/');
}

function extensionOf(path) {
  return basename(path).split('.').pop().toLowerCase();
}

function mimeForPath(path) {
  const ext = extensionOf(path);
  if (ext === 'vrm' || ext === 'glb') return 'model/gltf-binary';
  if (ext === 'gltf') return 'model/gltf+json';
  if (ext === 'fbx') return 'application/octet-stream';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'bin') return 'application/octet-stream';
  return 'application/octet-stream';
}
