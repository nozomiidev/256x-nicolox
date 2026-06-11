import * as THREE from 'three';
import { MOTION_POSE_KEYS } from '../emotes/MotionStudio.js';

const TMP_REST_INV = new THREE.Quaternion();
const TMP_LOCAL = new THREE.Quaternion();
const TMP_RELATIVE = new THREE.Quaternion();
const TMP_EULER = new THREE.Euler();
const CLIP_SAMPLE_LIMIT = 16;

const HUMANOID_TRACK_ALIASES = {
  hips: ['hips', 'hip', 'pelvis', 'root', 'mixamorigHips'],
  spine: ['spine', 'spine1', 'spine2', 'chest', 'upperChest', 'abdomen', 'torso', 'mixamorigSpine'],
  head: ['head', 'neckHead', 'mixamorigHead'],
  leftUpperArm: ['leftArm', 'leftUpperArm', 'lUpperArm', 'upperarm_l', 'mixamorigLeftArm', 'leftShoulder'],
  leftLowerArm: ['leftForeArm', 'leftForearm', 'leftLowerArm', 'lForeArm', 'lowerarm_l', 'mixamorigLeftForeArm'],
  leftHand: ['leftHand', 'lHand', 'leftWrist', 'hand_l', 'mixamorigLeftHand'],
  rightUpperArm: ['rightArm', 'rightUpperArm', 'rUpperArm', 'upperarm_r', 'mixamorigRightArm', 'rightShoulder'],
  rightLowerArm: ['rightForeArm', 'rightForearm', 'rightLowerArm', 'rForeArm', 'lowerarm_r', 'mixamorigRightForeArm'],
  rightHand: ['rightHand', 'rHand', 'rightWrist', 'hand_r', 'mixamorigRightHand'],
  leftUpperLeg: ['leftUpLeg', 'leftUpperLeg', 'leftThigh', 'lUpperLeg', 'thigh_l', 'mixamorigLeftUpLeg'],
  leftLowerLeg: ['leftLeg', 'leftLowerLeg', 'leftShin', 'leftCalf', 'lLowerLeg', 'calf_l', 'mixamorigLeftLeg'],
  leftFoot: ['leftFoot', 'lFoot', 'leftAnkle', 'foot_l', 'mixamorigLeftFoot'],
  rightUpperLeg: ['rightUpLeg', 'rightUpperLeg', 'rightThigh', 'rUpperLeg', 'thigh_r', 'mixamorigRightUpLeg'],
  rightLowerLeg: ['rightLeg', 'rightLowerLeg', 'rightShin', 'rightCalf', 'rLowerLeg', 'calf_r', 'mixamorigRightLeg'],
  rightFoot: ['rightFoot', 'rFoot', 'rightAnkle', 'foot_r', 'mixamorigRightFoot']
};

export function bakeAnimationClipToMotion({ clip, rig, frameRate = 12, maxFrames = CLIP_SAMPLE_LIMIT } = {}) {
  if (!clip || !rig?.available) return null;
  const duration = Math.max(0.25, Math.min(12, Number(clip.duration) || 1));
  const times = clipSampleTimes(duration, frameRate, maxFrames);
  const trackIndex = createTrackIndex(clip.tracks || []);
  const boneTracks = new Map();
  for (const key of MOTION_POSE_KEYS) {
    const bone = rig.bone?.(key);
    if (!bone) continue;
    const track = findTrackForBone(trackIndex.quaternion, bone.name);
    if (track) boneTracks.set(key, { bone, sampler: createTrackSampler(track) });
  }
  if (!boneTracks.size) return null;
  const hips = rig.bone?.('hips');
  const hipsPosition = hips ? findTrackForBone(trackIndex.position, hips.name) : null;
  const hipsPositionSampler = hipsPosition ? createTrackSampler(hipsPosition) : null;
  const hipsStart = hipsPositionSampler ? sampleVector3(hipsPositionSampler, 0) : null;
  const frames = times.map((time) => {
    const pose = zeroPose();
    const poseMask = [];
    for (const [key, { bone, sampler }] of boneTracks.entries()) {
      const rotation = sampleRelativeRotation(sampler, time, rig.rest.get(bone));
      pose[key] = rotation;
      if (rotationActive(rotation)) poseMask.push(key);
    }
    return {
      time,
      profile: rig.profile || 'relaxed',
      interpolation: 'linear',
      event: { effect: 'none', bubble: '' },
      root: sampleRootFromHips(hipsPositionSampler, hipsStart, time),
      pose,
      poseMask,
      tuning: { ...rig.tuning },
      capture: {
        source: 'animation-clip',
        clip: clip.name || 'clip',
        clipDuration: Number(duration.toFixed(3)),
        sampledTracks: boneTracks.size
      }
    };
  });
  return {
    version: 1,
    id: `clip-${cleanId(clip.name || 'animation')}-${Date.now().toString(36)}`,
    name: `Clip ${String(clip.name || 'animation').slice(0, 36)}`,
    duration,
    loop: false,
    frames,
    meta: {
      source: 'embedded-animation-clip',
      clipName: clip.name || '',
      clipDuration: duration,
      quaternionTracks: trackIndex.quaternion.length,
      mappedBoneTracks: boneTracks.size
    }
  };
}

export function bakeImportedAnimationClipToMotion({ clip, sourceName = '', frameRate = 12, maxFrames = CLIP_SAMPLE_LIMIT } = {}) {
  if (!clip?.tracks?.length) return null;
  const duration = Math.max(0.25, Math.min(12, Number(clip.duration) || 1));
  const times = clipSampleTimes(duration, frameRate, maxFrames);
  const trackIndex = createTrackIndex(clip.tracks || []);
  const boneTracks = mapHumanoidTracks(trackIndex.quaternion);
  if (!boneTracks.size) return null;

  const restRotations = new Map();
  for (const [key, { sampler }] of boneTracks.entries()) {
    restRotations.set(key, sampleQuaternion(sampler, 0));
  }
  const hipsTarget = boneTracks.get('hips')?.target || 'hips';
  const hipsPosition = findTrackForBone(trackIndex.position, hipsTarget);
  const hipsPositionSampler = hipsPosition ? createTrackSampler(hipsPosition) : null;
  const hipsStart = hipsPositionSampler ? sampleVector3(hipsPositionSampler, 0) : null;
  const rootScale = estimateImportedRootScale(hipsPositionSampler, hipsStart, times);

  const frames = times.map((time, index) => {
    const pose = zeroPose();
    const poseMask = [];
    for (const [key, { sampler }] of boneTracks.entries()) {
      const rotation = sampleRelativeRotation(sampler, time, restRotations.get(key));
      pose[key] = rotation;
      if (rotationActive(rotation)) poseMask.push(key);
    }
    return {
      time,
      profile: 'relaxed',
      interpolation: 'linear',
      event: { effect: index === Math.floor(times.length / 2) ? 'motion' : 'none', bubble: '' },
      root: sampleRootFromHips(hipsPositionSampler, hipsStart, time, rootScale),
      pose,
      poseMask,
      tuning: {
        armDrop: 0.85,
        armX: 0.12,
        armY: 0.85,
        armZ: 0.35,
        walkSwing: 0.9,
        walkStride: 0.9,
        kneeLift: 1,
        footRoll: 1,
        hipBounce: 1,
        bodyLean: 1,
        idle: 0.7
      },
      capture: {
        source: 'imported-animation-asset',
        clip: clip.name || 'clip',
        sourceName,
        clipDuration: Number(duration.toFixed(3)),
        sampledTracks: boneTracks.size
      }
    };
  });

  return {
    version: 1,
    id: `asset-clip-${cleanId(clip.name || sourceName || 'animation')}-${Date.now().toString(36)}`,
    name: `Asset ${String(clip.name || sourceName || 'animation').replace(/\.(glb|gltf|vrm|fbx)$/i, '').slice(0, 36)}`,
    duration,
    loop: false,
    transition: { fadeIn: 0.12, fadeOut: 0.18 },
    frames,
    meta: {
      source: 'imported-animation-asset',
      sourceName,
      clipName: clip.name || '',
      clipDuration: duration,
      quaternionTracks: trackIndex.quaternion.length,
      mappedBoneTracks: boneTracks.size,
      rootScale
    }
  };
}

export function clipSampleTimes(duration, frameRate = 12, maxFrames = CLIP_SAMPLE_LIMIT) {
  const safeDuration = Math.max(0.25, Math.min(12, Number(duration) || 1));
  const safeFps = Math.max(4, Math.min(60, Math.round(Number(frameRate) || 12)));
  const safeMax = Math.max(2, Math.min(CLIP_SAMPLE_LIMIT, Math.round(Number(maxFrames) || CLIP_SAMPLE_LIMIT)));
  const frameCount = Math.max(1, Math.ceil(safeDuration * safeFps));
  const stride = Math.max(1, Math.ceil(frameCount / Math.max(1, safeMax - 1)));
  const times = [];
  for (let frame = 0; frame <= frameCount; frame += stride) {
    times.push(roundSeconds(Math.min(safeDuration, frame / safeFps)));
  }
  if (Math.abs(times[times.length - 1] - safeDuration) > 0.001) times.push(roundSeconds(safeDuration));
  const unique = [...new Set(times)].sort((a, b) => a - b);
  while (unique.length > safeMax) unique.splice(Math.max(1, unique.length - 2), 1);
  unique[0] = 0;
  unique[unique.length - 1] = roundSeconds(safeDuration);
  return unique;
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
  let target = name.slice(0, -(`.${property}`.length));
  const boneMatch = target.match(/bones\[([^\]]+)\]$/);
  if (boneMatch) target = boneMatch[1];
  target = target.split('/').pop() || target;
  target = target.split('|').pop() || target;
  target = target.replace(/^"(.*)"$/, '$1');
  return { target, property };
}

function findTrackForBone(entries, boneName) {
  const compact = compactName(boneName);
  if (!compact) return null;
  const exact = entries.find((entry) => entry.compact === compact);
  if (exact) return exact.track;
  const suffix = entries.find((entry) => entry.compact.endsWith(compact));
  if (suffix) return suffix.track;
  const includes = entries.find((entry) => entry.compact.includes(compact) || compact.includes(entry.compact));
  return includes?.track || null;
}

function mapHumanoidTracks(quaternionTracks = []) {
  const mapped = new Map();
  for (const key of MOTION_POSE_KEYS) {
    const aliases = (HUMANOID_TRACK_ALIASES[key] || [key]).map(compactName);
    const exact = quaternionTracks.find((entry) => aliases.includes(entry.compact));
    const fuzzy = exact || quaternionTracks.find((entry) => aliases.some((alias) => entry.compact.endsWith(alias) || entry.compact.includes(alias) || alias.includes(entry.compact)));
    if (fuzzy) mapped.set(key, { track: fuzzy.track, target: fuzzy.target, sampler: createTrackSampler(fuzzy.track) });
  }
  return mapped;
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

function sampleRelativeRotation(sampler, time, rest) {
  const values = sampler.interpolant.evaluate(Math.max(0, Number(time) || 0));
  TMP_LOCAL.fromArray(values).normalize();
  if (rest) TMP_REST_INV.copy(rest).invert();
  else TMP_REST_INV.identity();
  TMP_RELATIVE.copy(TMP_REST_INV).multiply(TMP_LOCAL);
  TMP_EULER.setFromQuaternion(TMP_RELATIVE, 'XYZ');
  return {
    x: clamp(TMP_EULER.x, -1.75, 1.75),
    y: clamp(TMP_EULER.y, -1.75, 1.75),
    z: clamp(TMP_EULER.z, -1.75, 1.75)
  };
}

function sampleRootFromHips(sampler, start, time, scale = 1) {
  if (!sampler || !start) {
    return { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 };
  }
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

function estimateImportedRootScale(sampler, start, times = []) {
  if (!sampler || !start) return 1;
  let maxDelta = 0;
  for (const time of times) {
    const current = sampleVector3(sampler, time);
    maxDelta = Math.max(maxDelta, Math.abs(current.x - start.x), Math.abs(current.y - start.y), Math.abs(current.z - start.z));
  }
  if (maxDelta > 40) return 0.01;
  if (maxDelta > 10) return 0.05;
  if (maxDelta > 4) return 0.18;
  return 1;
}

function sampleVector3(sampler, time) {
  const values = sampler.interpolant.evaluate(Math.max(0, Number(time) || 0));
  return {
    x: Number(values[0]) || 0,
    y: Number(values[1]) || 0,
    z: Number(values[2]) || 0
  };
}

function zeroPose() {
  return Object.fromEntries(MOTION_POSE_KEYS.map((key) => [key, { x: 0, y: 0, z: 0 }]));
}

function rotationActive(rotation = {}) {
  return Math.abs(rotation.x || 0) > 0.001 || Math.abs(rotation.y || 0) > 0.001 || Math.abs(rotation.z || 0) > 0.001;
}

function compactName(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function cleanId(value) {
  return (
    String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'animation'
  );
}

function clamp(value, min, max) {
  const number = Number(value) || 0;
  return Math.max(min, Math.min(max, number));
}

function roundSeconds(value) {
  return Number((Number(value) || 0).toFixed(3));
}
