import * as THREE from 'three';
import { MOTION_POSE_KEYS } from '../emotes/MotionStudio.js';

const TMP_REST_INV = new THREE.Quaternion();
const TMP_LOCAL = new THREE.Quaternion();
const TMP_RELATIVE = new THREE.Quaternion();
const TMP_EULER = new THREE.Euler();
const CLIP_SAMPLE_LIMIT = 16;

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

function createTrackSampler(track) {
  return {
    valueSize: track.getValueSize(),
    interpolant: track.createInterpolant(new Float32Array(track.getValueSize()))
  };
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

function sampleRootFromHips(sampler, start, time) {
  if (!sampler || !start) {
    return { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 };
  }
  const current = sampleVector3(sampler, time);
  return {
    x: clamp(current.x - start.x, -2, 2),
    y: clamp(current.y - start.y, -1, 2),
    z: clamp(current.z - start.z, -2, 2),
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
