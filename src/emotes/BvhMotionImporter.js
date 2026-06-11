import * as THREE from 'three';
import { BVHLoader } from 'three/examples/jsm/loaders/BVHLoader.js';
import { MOTION_POSE_KEYS } from './MotionStudio.js';

const SAMPLE_LIMIT = 16;
const TMP_QUAT = new THREE.Quaternion();
const TMP_REST_INV = new THREE.Quaternion();
const TMP_RELATIVE = new THREE.Quaternion();
const TMP_EULER = new THREE.Euler();

const BVH_BONE_ALIASES = {
  hips: ['hips', 'hip', 'pelvis', 'root'],
  spine: ['spine', 'spine1', 'chest', 'abdomen', 'torso'],
  head: ['head', 'neckhead'],
  leftUpperArm: ['leftuparm', 'leftarm', 'lupperarm', 'larm', 'leftshoulder'],
  leftLowerArm: ['leftforearm', 'leftlowerarm', 'lforearm', 'llowerarm'],
  leftHand: ['lefthand', 'lhand', 'leftwrist'],
  rightUpperArm: ['rightuparm', 'rightarm', 'rupperarm', 'rarm', 'rightshoulder'],
  rightLowerArm: ['rightforearm', 'rightlowerarm', 'rforearm', 'rlowerarm'],
  rightHand: ['righthand', 'rhand', 'rightwrist'],
  leftUpperLeg: ['leftupleg', 'leftthigh', 'leftleg', 'lupperleg', 'lthigh'],
  leftLowerLeg: ['leftleg', 'leftlowerleg', 'leftshin', 'leftcalf', 'llowerleg', 'lshin'],
  leftFoot: ['leftfoot', 'lfoot', 'leftankle'],
  rightUpperLeg: ['rightupleg', 'rightthigh', 'rightleg', 'rupperleg', 'rthigh'],
  rightLowerLeg: ['rightleg', 'rightlowerleg', 'rightshin', 'rightcalf', 'rlowerleg', 'rshin'],
  rightFoot: ['rightfoot', 'rfoot', 'rightankle']
};

export function importBvhMotion(text, { name = 'BVH motion', frameRate = 12, maxFrames = SAMPLE_LIMIT } = {}) {
  const loader = new BVHLoader();
  const parsed = loader.parse(String(text || ''));
  const clip = parsed.clip;
  const bones = parsed.skeleton?.bones || [];
  if (!clip?.tracks?.length || !bones.length) throw new Error('BVH contains no usable skeleton animation.');

  const duration = Math.max(0.25, Math.min(12, Number(clip.duration) || 1));
  const times = sampleTimes(duration, frameRate, maxFrames);
  const trackIndex = createTrackIndex(clip.tracks);
  const boneTracks = mapBvhBoneTracks(trackIndex.quaternion, bones);
  if (!boneTracks.size) throw new Error('BVH bones could not be mapped to the humanoid motion schema.');

  const rootBone = boneTracks.get('hips')?.bone || bones[0];
  const rootPositionTrack = findTrackForBone(trackIndex.position, rootBone.name);
  const rootPositionSampler = rootPositionTrack ? createTrackSampler(rootPositionTrack) : null;
  const rootStart = rootPositionSampler ? sampleVector3(rootPositionSampler, 0) : null;
  const rootScale = estimateRootScale(bones);
  const restRotations = new Map();
  for (const [key, { sampler }] of boneTracks.entries()) {
    restRotations.set(key, sampleQuaternion(sampler, 0));
  }

  const frames = times.map((time, index) => {
    const pose = zeroPose();
    const poseMask = [];
    for (const [key, { sampler }] of boneTracks.entries()) {
      const rotation = sampleRelativeRotation(sampler, restRotations.get(key), time);
      pose[key] = rotation;
      if (rotationActive(rotation)) poseMask.push(key);
    }
    return {
      time,
      profile: 'relaxed',
      interpolation: 'linear',
      event: { effect: index === Math.floor(times.length / 2) ? 'trail' : 'none', bubble: '' },
      root: sampleRoot(rootPositionSampler, rootStart, time, rootScale),
      pose,
      poseMask,
      tuning: {
        armDrop: 1,
        armX: 0.15,
        armY: 0.95,
        armZ: 0.45,
        walkSwing: 0.85,
        walkStride: 0.9,
        kneeLift: 1,
        footRoll: 1,
        hipBounce: 1,
        bodyLean: 1,
        idle: 0.45
      },
      capture: {
        source: 'bvh',
        mappedBones: boneTracks.size,
        sourceDuration: Number(duration.toFixed(3))
      }
    };
  });

  return {
    version: 1,
    id: `bvh-${cleanId(name)}-${Date.now().toString(36)}`,
    name: `BVH ${String(name || 'motion').replace(/\.bvh$/i, '').slice(0, 36)}`,
    duration,
    loop: false,
    transition: { fadeIn: 0.12, fadeOut: 0.18 },
    frames,
    meta: {
      source: 'bvh',
      boneCount: bones.length,
      trackCount: clip.tracks.length,
      mappedBones: boneTracks.size
    }
  };
}

function mapBvhBoneTracks(quaternionTracks, bones) {
  const mapped = new Map();
  const boneByCompact = new Map(bones.map((bone) => [compactName(bone.name), bone]));
  for (const key of MOTION_POSE_KEYS) {
    const aliases = BVH_BONE_ALIASES[key] || [key];
    const candidates = aliases.map(compactName);
    const bone =
      candidates.map((candidate) => boneByCompact.get(candidate)).find(Boolean) ||
      bones.find((candidateBone) => candidates.some((candidate) => compactName(candidateBone.name).includes(candidate)));
    if (!bone) continue;
    const track = findTrackForBone(quaternionTracks, bone.name);
    if (track) mapped.set(key, { bone, sampler: createTrackSampler(track) });
  }
  return mapped;
}

function createTrackIndex(tracks = []) {
  const index = { quaternion: [], position: [] };
  for (const track of tracks) {
    const parsed = parseTrackTarget(track?.name || '');
    if (!parsed.property || !index[parsed.property]) continue;
    index[parsed.property].push({ track, target: parsed.target, compact: compactName(parsed.target) });
  }
  return index;
}

function parseTrackTarget(name) {
  const property = name.endsWith('.quaternion') ? 'quaternion' : name.endsWith('.position') ? 'position' : '';
  if (!property) return { target: '', property: '' };
  const target = name.slice(0, -(`.${property}`.length)).split('/').pop() || '';
  return { target, property };
}

function findTrackForBone(entries, boneName) {
  const compact = compactName(boneName);
  return entries.find((entry) => entry.compact === compact)?.track || entries.find((entry) => entry.compact.includes(compact) || compact.includes(entry.compact))?.track || null;
}

function createTrackSampler(track) {
  return {
    valueSize: track.getValueSize(),
    interpolant: track.createInterpolant(new Float32Array(track.getValueSize()))
  };
}

function sampleQuaternion(sampler, time) {
  const values = sampler.interpolant.evaluate(Math.max(0, Number(time) || 0));
  return new THREE.Quaternion().fromArray(values).normalize();
}

function sampleRelativeRotation(sampler, rest, time) {
  const values = sampler.interpolant.evaluate(Math.max(0, Number(time) || 0));
  TMP_QUAT.fromArray(values).normalize();
  TMP_REST_INV.copy(rest || identityQuaternion()).invert();
  TMP_RELATIVE.copy(TMP_REST_INV).multiply(TMP_QUAT);
  TMP_EULER.setFromQuaternion(TMP_RELATIVE, 'XYZ');
  return {
    x: clamp(TMP_EULER.x, -1.75, 1.75),
    y: clamp(TMP_EULER.y, -1.75, 1.75),
    z: clamp(TMP_EULER.z, -1.75, 1.75)
  };
}

function sampleRoot(sampler, start, time, scale) {
  if (!sampler || !start) return { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 };
  const current = sampleVector3(sampler, time);
  return {
    x: clamp((current.x - start.x) * scale, -2, 2),
    y: clamp((current.y - start.y) * scale, -1, 2),
    z: clamp((current.z - start.z) * scale, -2, 2),
    rotX: 0,
    rotY: 0,
    rotZ: 0,
    scale: 1
  };
}

function sampleVector3(sampler, time) {
  const values = sampler.interpolant.evaluate(Math.max(0, Number(time) || 0));
  return {
    x: Number(values[0]) || 0,
    y: Number(values[1]) || 0,
    z: Number(values[2]) || 0
  };
}

function sampleTimes(duration, frameRate = 12, maxFrames = SAMPLE_LIMIT) {
  const safeDuration = Math.max(0.25, Math.min(12, Number(duration) || 1));
  const safeFps = Math.max(4, Math.min(60, Math.round(Number(frameRate) || 12)));
  const safeMax = Math.max(2, Math.min(SAMPLE_LIMIT, Math.round(Number(maxFrames) || SAMPLE_LIMIT)));
  const frameCount = Math.max(1, Math.ceil(safeDuration * safeFps));
  const stride = Math.max(1, Math.ceil(frameCount / Math.max(1, safeMax - 1)));
  const times = [];
  for (let frame = 0; frame <= frameCount; frame += stride) times.push(roundSeconds(Math.min(safeDuration, frame / safeFps)));
  if (Math.abs(times[times.length - 1] - safeDuration) > 0.001) times.push(roundSeconds(safeDuration));
  const unique = [...new Set(times)].sort((a, b) => a - b);
  while (unique.length > safeMax) unique.splice(Math.max(1, unique.length - 2), 1);
  unique[0] = 0;
  unique[unique.length - 1] = roundSeconds(safeDuration);
  return unique;
}

function estimateRootScale(bones) {
  const root = bones[0];
  root?.updateWorldMatrix?.(true, true);
  const bounds = new THREE.Box3();
  for (const bone of bones) bounds.expandByPoint(bone.getWorldPosition(new THREE.Vector3()));
  const height = bounds.getSize(new THREE.Vector3()).y;
  if (!Number.isFinite(height) || height <= 0.001) return 0.01;
  return clamp(1.45 / height, 0.005, 0.08);
}

function zeroPose() {
  return Object.fromEntries(MOTION_POSE_KEYS.map((key) => [key, { x: 0, y: 0, z: 0 }]));
}

function rotationActive(rotation = {}) {
  return Math.abs(rotation.x || 0) > 0.001 || Math.abs(rotation.y || 0) > 0.001 || Math.abs(rotation.z || 0) > 0.001;
}

function compactName(value) {
  return String(value || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

function cleanId(value) {
  return String(value || 'motion').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'motion';
}

function identityQuaternion() {
  return new THREE.Quaternion();
}

function clamp(value, min, max) {
  const number = Number(value) || 0;
  return Math.max(min, Math.min(max, number));
}

function roundSeconds(value) {
  return Number((Number(value) || 0).toFixed(3));
}
