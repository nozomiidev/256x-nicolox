import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const MAX_RUNTIME_FILE_BYTES = 8 * 1024 * 1024;
const AVATAR_FORMATS = new Set(['glb', 'gltf', 'vrm', 'fbx']);
const PUBLIC_RELEASE = process.env.PUBLIC_RELEASE === '1';

const errors = [];
const warnings = [];

const avatars = readJson('public/manifest/avatars.json');
const worlds = readJson('public/manifest/worlds.json');
const emotes = readJson('public/manifest/emotes.json');
const ledger = readJson('public/assets/licenses/assets.json');
const ledgerIds = new Set((ledger.assets || []).map((asset) => asset.id));

if (!Array.isArray(avatars)) fail('public/manifest/avatars.json must be an array.');
if (!Array.isArray(worlds)) fail('public/manifest/worlds.json must be an array.');
if (!Array.isArray(emotes)) fail('public/manifest/emotes.json must be an array.');
if ((avatars || []).length < 10) fail(`Expected at least 10 avatar samples, found ${(avatars || []).length}.`);

validateUniqueIds('avatar', avatars || []);
validateUniqueIds('world', worlds || []);
validateUniqueIds('emote', emotes || []);

for (const avatar of avatars || []) validateAvatar(avatar);
for (const world of worlds || []) validateWorld(world);

if (errors.length) {
  console.error('\nAsset validation failed:');
  errors.forEach((error) => console.error(`- ${error}`));
  if (warnings.length) {
    console.warn('\nWarnings:');
    warnings.forEach((warning) => console.warn(`- ${warning}`));
  }
  process.exit(1);
}

console.log(`Asset validation ok: ${avatars.length} avatars, ${worlds.length} worlds, ${emotes.length} emotes.`);
if (warnings.length) {
  console.warn('Warnings:');
  warnings.forEach((warning) => console.warn(`- ${warning}`));
}

function validateAvatar(asset) {
  const id = requireText(asset.id, 'avatar.id');
  requireText(asset.name, `${id}.name`);
  const format = requireText(asset.format, `${id}.format`).toLowerCase();
  if (!AVATAR_FORMATS.has(format)) fail(`${id}.format must be one of ${[...AVATAR_FORMATS].join(', ')}.`);
  requireText(asset.author, `${id}.author`);
  requireText(asset.source, `${id}.source`);
  requireText(asset.license, `${id}.license`);
  requireText(asset.redistribution, `${id}.redistribution`);
  validatePublicFile(asset.url, `${id}.url`, true);
  if (asset.thumbnail) validatePublicFile(asset.thumbnail, `${id}.thumbnail`, false);
  for (const file of asset.files || []) validatePublicFile(file, `${id}.files`, false);
  if (!ledgerIds.has(id)) warn(`${id} is missing from public/assets/licenses/assets.json.`);
  if (PUBLIC_RELEASE && isPrivateDevSample(asset)) {
    fail(`${id} is marked as a private-development sample and cannot pass PUBLIC_RELEASE=1 validation.`);
  }
  if (!Array.isArray(asset.emotes) || asset.emotes.length < 6) warn(`${id} should expose the six baseline emotes.`);
  if (Number(asset.polycount) > 512) warn(`${id} exceeds the 512 triangle soft budget (${asset.polycount}).`);
}

function validateWorld(world) {
  const id = requireText(world.id, 'world.id');
  for (const prop of world.props || []) {
    requireText(prop.id, `${id}.prop.id`);
    requireText(prop.name, `${id}.${prop.id}.name`);
    if (prop.url) validatePublicFile(prop.url, `${id}.${prop.id}.url`, true);
    for (const file of prop.files || []) validatePublicFile(file, `${id}.${prop.id}.files`, false);
    if (prop.id && !ledgerIds.has(prop.id)) warn(`${prop.id} is missing from public/assets/licenses/assets.json.`);
  }
}

function isPrivateDevSample(asset) {
  return (
    asset.tags?.includes('private-dev-sample') ||
    /private-development sample/i.test(asset.redistribution || '') ||
    /review .*before public release/i.test(`${asset.license || ''} ${asset.notes || ''}`)
  );
}

function validateUniqueIds(kind, items) {
  const seen = new Set();
  for (const item of items) {
    if (!item?.id) continue;
    if (seen.has(item.id)) fail(`Duplicate ${kind} id: ${item.id}`);
    seen.add(item.id);
  }
}

function validatePublicFile(value, field, required) {
  if (!value) {
    if (required) fail(`${field} is required.`);
    return;
  }
  if (/^(https?:|data:|blob:|file:)/i.test(value) || path.isAbsolute(value) || value.includes('..')) {
    fail(`${field} must be a safe public/ relative path: ${value}`);
    return;
  }
  const fullPath = path.join(PUBLIC_DIR, value);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    fail(`${field} escapes public/: ${value}`);
    return;
  }
  if (!fs.existsSync(fullPath)) {
    fail(`${field} does not exist: public/${value}`);
    return;
  }
  const size = fs.statSync(fullPath).size;
  if (size > MAX_RUNTIME_FILE_BYTES) warn(`${field} is ${formatBytes(size)}; prefer assets under ${formatBytes(MAX_RUNTIME_FILE_BYTES)}.`);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  } catch (error) {
    fail(`${file} is not valid JSON: ${error.message}`);
    return null;
  }
}

function requireText(value, field) {
  const text = String(value || '').trim();
  if (!text) fail(`${field} is required.`);
  return text;
}

function fail(message) {
  errors.push(message);
}

function warn(message) {
  warnings.push(message);
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
