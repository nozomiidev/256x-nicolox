import fs from 'node:fs';
import path from 'node:path';

const files = process.argv.slice(2);

if (!files.length) {
  console.error('Usage: node scripts/repair-gltf-pbr.mjs <file.gltf> [...]');
  process.exit(1);
}

for (const file of files) {
  const fullPath = path.resolve(process.cwd(), file);
  const document = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  const converted = convertSpecGloss(document);
  fs.writeFileSync(fullPath, `${JSON.stringify(document, null, 2)}\n`);
  console.log(`${path.relative(process.cwd(), fullPath)}: converted ${converted} material(s)`);
}

function convertSpecGloss(document) {
  let converted = 0;
  for (const material of document.materials || []) {
    const specGloss = material.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (!specGloss) continue;
    const pbr = {
      ...(material.pbrMetallicRoughness || {}),
      metallicFactor: 0,
      roughnessFactor: 1 - clamp01(specGloss.glossinessFactor ?? 0.35)
    };
    if (specGloss.diffuseFactor) pbr.baseColorFactor = specGloss.diffuseFactor.map((value) => Number(value));
    if (specGloss.diffuseTexture) pbr.baseColorTexture = { ...specGloss.diffuseTexture };
    material.pbrMetallicRoughness = pbr;
    delete material.extensions.KHR_materials_pbrSpecularGlossiness;
    if (!Object.keys(material.extensions).length) delete material.extensions;
    converted += 1;
  }
  stripExtension(document, 'extensionsRequired');
  stripExtension(document, 'extensionsUsed');
  return converted;
}

function stripExtension(document, key) {
  if (!Array.isArray(document[key])) return;
  document[key] = document[key].filter((extension) => extension !== 'KHR_materials_pbrSpecularGlossiness');
  if (!document[key].length) delete document[key];
}

function clamp01(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0.35;
  return Math.max(0, Math.min(1, number));
}
