import * as THREE from 'three';

export const MATERIAL_MODES = ['source', 'flat', 'toon', 'unlit', 'clay'];

const MATERIAL_MODE_LABELS = {
  source: 'Source',
  flat: 'Flat PBR',
  toon: 'Toon',
  unlit: 'Unlit',
  clay: 'Clay'
};

export class MaterialController {
  constructor(root, config = {}, mode = 'source') {
    this.root = root;
    this.config = config || {};
    this.meshes = collectMeshes(root);
    this.source = new Map(this.meshes.map((mesh) => [mesh, cloneMaterialTree(mesh.material)]));
    this.generated = [];
    this.mode = 'source';
    this.setMode(mode || this.config.mode || 'source');
  }

  setMode(mode = 'source') {
    const next = MATERIAL_MODES.includes(mode) ? mode : 'source';
    if (next === this.mode) return this.mode;
    this.disposeGenerated();
    this.mode = next;
    for (const mesh of this.meshes) {
      const source = this.source.get(mesh);
      mesh.material = next === 'source' ? this.cloneSourceTree(source) : this.createMaterialTree(source, next);
    }
    return this.mode;
  }

  cloneSourceTree(source) {
    const material = cloneMaterialTree(source);
    materialArray(material).forEach((item) => {
      if (item) this.generated.push(item);
    });
    return material;
  }

  createMaterialTree(source, mode) {
    if (Array.isArray(source)) return source.map((material) => this.createMaterial(material, mode));
    return this.createMaterial(source, mode);
  }

  createMaterial(source, mode) {
    const material = makeMaterial(source, mode);
    this.generated.push(material);
    return material;
  }

  summary() {
    const materials = [];
    const textures = new Map();
    let transparentCount = 0;
    let flatCount = 0;
    let unlitCount = 0;
    for (const mesh of this.meshes) {
      const meshMaterials = materialArray(mesh.material);
      for (const material of meshMaterials) {
        if (!material) continue;
        materials.push(material);
        if (material.transparent || material.opacity < 1) transparentCount += 1;
        if (material.flatShading) flatCount += 1;
        if (material.isMeshBasicMaterial) unlitCount += 1;
        collectTextures(material, textures);
      }
    }
    const textureSizes = [...textures.values()].sort((a, b) => b.pixels - a.pixels);
    const maxTextureSide = textureSizes.reduce((max, item) => Math.max(max, item.width, item.height), 0);
    const warnings = [];
    if (maxTextureSide > 512) warnings.push(`Large texture side detected: ${maxTextureSide}px`);
    if (materials.length > 8) warnings.push(`High material count for a 256fes avatar: ${materials.length}`);
    const typeCounts = countBy(materials.map((material) => material.type || 'Material'));
    return {
      mode: this.mode,
      modeLabel: MATERIAL_MODE_LABELS[this.mode] || this.mode,
      meshCount: this.meshes.length,
      materialCount: materials.length,
      textureCount: textures.size,
      textureSizes: textureSizes.map((item) => item.size),
      maxTextureSide,
      transparentCount,
      flatCount,
      unlitCount,
      typeCounts,
      warnings
    };
  }

  dispose() {
    this.disposeGenerated();
    for (const source of this.source.values()) disposeMaterialTree(source);
    this.source.clear();
  }

  disposeGenerated() {
    this.generated.forEach((material) => material.dispose?.());
    this.generated = [];
  }
}

function collectMeshes(root) {
  const meshes = [];
  root.traverse((object) => {
    if (object.isMesh && !object.userData?.ignoreBounds) meshes.push(object);
  });
  return meshes;
}

function cloneMaterialTree(material) {
  if (Array.isArray(material)) return material.map((item) => item?.clone?.() || item);
  return material?.clone?.() || material;
}

function disposeMaterialTree(material) {
  materialArray(material).forEach((item) => item?.dispose?.());
}

function materialArray(material) {
  return Array.isArray(material) ? material : [material];
}

function makeMaterial(source, mode) {
  const common = materialCommon(source);
  if (mode === 'unlit') {
    return new THREE.MeshBasicMaterial(common);
  }
  if (mode === 'toon') {
    return new THREE.MeshToonMaterial({
      ...common,
      emissive: source?.emissive?.clone?.() || new THREE.Color(0x000000),
      emissiveMap: source?.emissiveMap || null,
      emissiveIntensity: Number.isFinite(source?.emissiveIntensity) ? source.emissiveIntensity : 0
    });
  }
  if (mode === 'clay') {
    return new THREE.MeshStandardMaterial({
      color: new THREE.Color(0xbeb7a2),
      roughness: 0.92,
      metalness: 0,
      flatShading: true
    });
  }
  return new THREE.MeshStandardMaterial({
    ...common,
    normalMap: source?.normalMap || null,
    roughnessMap: source?.roughnessMap || null,
    metalnessMap: source?.metalnessMap || null,
    aoMap: source?.aoMap || null,
    roughness: Number.isFinite(source?.roughness) ? Math.max(0.45, source.roughness) : 0.86,
    metalness: Number.isFinite(source?.metalness) ? source.metalness : 0,
    flatShading: true
  });
}

function materialCommon(source) {
  return {
    name: source?.name || '',
    color: source?.color?.clone?.() || new THREE.Color(0xffffff),
    map: source?.map || null,
    alphaMap: source?.alphaMap || null,
    transparent: Boolean(source?.transparent),
    opacity: Number.isFinite(source?.opacity) ? source.opacity : 1,
    alphaTest: Number.isFinite(source?.alphaTest) ? source.alphaTest : 0,
    side: source?.side ?? THREE.FrontSide,
    vertexColors: Boolean(source?.vertexColors),
    fog: source?.fog ?? true
  };
}

function collectTextures(material, textures) {
  for (const value of Object.values(material || {})) {
    if (!value?.isTexture) continue;
    const image = value.image;
    const width = Number(image?.width) || 0;
    const height = Number(image?.height) || 0;
    const size = width && height ? `${width}x${height}` : 'unknown';
    textures.set(value.uuid, { size, width, height, pixels: width * height });
  }
}

function countBy(values) {
  return values.reduce((counts, value) => {
    counts[value] = (counts[value] || 0) + 1;
    return counts;
  }, {});
}
