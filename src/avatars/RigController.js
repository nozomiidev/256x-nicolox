import * as THREE from 'three';
import { SkinWeightOverlay } from './SkinWeightOverlay.js';

const TMP_EULER = new THREE.Euler();
const TMP_QUAT = new THREE.Quaternion();
const TMP_TARGET_QUAT = new THREE.Quaternion();
const RIG_SCHEMA_VERSION = 1;
const CAPTURE_EPSILON = 0.001;

export const DEFAULT_RIG_TUNING = {
  armDrop: 1,
  armX: 0.15,
  armY: 0.95,
  armZ: 0.45,
  walkSwing: 1,
  walkStride: 1,
  kneeLift: 1,
  footRoll: 1,
  hipBounce: 1,
  bodyLean: 1,
  idle: 1
};

export const RIG_TUNING_LIMITS = {
  armDrop: [-2, 2],
  armX: [-2, 2],
  armY: [-2, 2],
  armZ: [-2, 2],
  walkSwing: [0, 2],
  walkStride: [0, 2],
  kneeLift: [0, 2],
  footRoll: [0, 2],
  hipBounce: [0, 2],
  bodyLean: [0, 2],
  idle: [0, 2]
};

const DEFAULT_BONE_DEFS = {
  hips: [['hip'], ['pelvis']],
  spine: [['spine'], ['chest']],
  head: [['head']],
  leftUpperArm: [['upper', 'arm', 'left'], ['upperarm', 'left'], ['upperarm', 'l'], ['bip', 'l', 'upperarm']],
  rightUpperArm: [['upper', 'arm', 'right'], ['upperarm', 'right'], ['upperarm', 'r'], ['bip', 'r', 'upperarm']],
  leftLowerArm: [['lower', 'arm', 'left'], ['forearm', 'left'], ['lowerarm', 'l'], ['bip', 'l', 'lowerarm']],
  rightLowerArm: [['lower', 'arm', 'right'], ['forearm', 'right'], ['lowerarm', 'r'], ['bip', 'r', 'lowerarm']],
  leftHand: [['hand', 'left'], ['hand', 'l'], ['bip', 'l', 'hand']],
  rightHand: [['hand', 'right'], ['hand', 'r'], ['bip', 'r', 'hand']],
  leftUpperLeg: [['upper', 'leg', 'left'], ['upperleg', 'left'], ['thigh', 'left'], ['upperleg', 'l'], ['bip', 'l', 'upperleg']],
  rightUpperLeg: [['upper', 'leg', 'right'], ['upperleg', 'right'], ['thigh', 'right'], ['upperleg', 'r'], ['bip', 'r', 'upperleg']],
  leftLowerLeg: [['lower', 'leg', 'left'], ['lowerleg', 'left'], ['calf', 'left'], ['lowerleg', 'l'], ['bip', 'l', 'lowerleg']],
  rightLowerLeg: [['lower', 'leg', 'right'], ['lowerleg', 'right'], ['calf', 'right'], ['lowerleg', 'r'], ['bip', 'r', 'lowerleg']],
  leftFoot: [['foot', 'left'], ['foot', 'l'], ['bip', 'l', 'foot']],
  rightFoot: [['foot', 'right'], ['foot', 'r'], ['bip', 'r', 'foot']]
};

export const RIG_BONE_KEYS = Object.keys(DEFAULT_BONE_DEFS);

export class RigController {
  constructor(scene, rigConfig = {}, savedPreset = null) {
    this.scene = scene;
    this.config = rigConfig || {};
    this.bones = collectBones(scene);
    this.manualBoneMap = normalizeBoneMap({ ...(this.config.boneMap || {}), ...(savedPreset?.boneMap || {}) });
    this.map = this.mapBones();
    this.rest = new Map(this.bones.map((bone) => [bone, bone.quaternion.clone()]));
    this.available = this.bones.length > 0;
    this.profile = normalizeProfile(savedPreset?.profile || this.config.profile || 'relaxed');
    this.tuning = createTuning(this.config.tuning, savedPreset?.tuning);
    this.presetSource = savedPreset ? 'local' : this.config.profile || this.config.tuning || this.config.boneMap ? 'manifest' : 'runtime-default';
    this.skeletonHelper = null;
    this.axisHelpers = [];
    this.axisVisible = false;
    this.axisVersionKey = '';
    this.skinStats = inspectSkin(scene);
    this.skinWeightOverlay = new SkinWeightOverlay(scene);
  }

  mapBones() {
    const map = {};
    this.mapSources = {};
    this.invalidManualBoneMap = {};
    const defs = mergeBoneDefs(DEFAULT_BONE_DEFS, this.config.boneAliases);
    for (const [key, candidates] of Object.entries(defs)) {
      const manualName = this.manualBoneMap[key];
      const manual = manualName ? this.findBoneByName(manualName) : null;
      if (manual) {
        map[key] = manual;
        this.mapSources[key] = 'manual';
        continue;
      }
      if (manualName) this.invalidManualBoneMap[key] = manualName;
      map[key] = this.findBone(candidates);
      this.mapSources[key] = map[key] ? 'auto' : 'missing';
    }
    return map;
  }

  findBoneByName(name) {
    const rawName = String(name || '');
    if (!rawName) return null;
    const compact = normalizeName(rawName);
    return this.bones.find((bone) => bone.name === rawName) || this.bones.find((bone) => normalizeName(bone.name) === compact) || null;
  }

  findBone(candidates) {
    const normalized = this.bones.map((bone) => ({
      bone,
      compact: normalizeName(bone.name),
      raw: String(bone.name || '').toLowerCase(),
      tokens: tokenizeName(bone.name),
      side: detectSide(bone.name)
    }));
    for (const terms of candidates) {
      const found = normalized.find((info) => terms.every((term) => matchesTerm(term, info)));
      if (found) return found.bone;
    }
    return null;
  }

  reset() {
    for (const bone of this.bones) {
      bone.quaternion.copy(this.rest.get(bone));
    }
  }

  apply(time, locomotion, emote, poseOverride = null) {
    if (!this.available) return;
    const profile = normalizeProfile(poseOverride?.profile || this.profile);
    const baseTuning = this.tuning;
    const poseWeight = clamp01(poseOverride?.weight ?? 1);
    if (poseOverride?.tuning) {
      const targetTuning = createTuning(this.tuning, poseOverride.tuning);
      this.tuning = blendTuning(baseTuning, targetTuning, poseWeight);
    }
    if (profile === 'relaxed') this.applyReadableRestPose();
    if (profile === 'a-pose') this.applyAPose();
    this.applyIdle(time);
    if (locomotion?.grounded === false) this.applyAirborne(locomotion.speed || 0);
    else if (locomotion?.moving) this.applyWalk(time, locomotion.speed || 1, locomotion);
    if (emote?.id) this.applyEmote(emote.id, emote.phase, emote.beat);
    if (poseOverride?.pose) this.applyPose(poseOverride.pose, poseWeight, poseOverride.poseMask);
    this.tuning = baseTuning;
  }

  applyReadableRestPose() {
    const drop = this.tuning.armDrop;
    this.rotate('leftUpperArm', this.tuning.armX * drop, this.tuning.armY * drop, this.tuning.armZ * drop);
    this.rotate('rightUpperArm', this.tuning.armX * drop, -this.tuning.armY * drop, -this.tuning.armZ * drop);
    this.rotate('leftLowerArm', 0.05 * drop, 0.25 * drop, 0.3 * drop);
    this.rotate('rightLowerArm', 0.05 * drop, -0.25 * drop, -0.3 * drop);
  }

  applyAPose() {
    this.rotate('leftUpperArm', 0.05, 0.48, 0.18);
    this.rotate('rightUpperArm', 0.05, -0.48, -0.18);
    this.rotate('leftLowerArm', 0.02, 0.12, 0.1);
    this.rotate('rightLowerArm', 0.02, -0.12, -0.1);
  }

  applyIdle(time) {
    const breath = Math.sin(time * 2.1) * 0.035 * this.tuning.idle;
    this.rotate('spine', breath, 0, 0);
    this.rotate('head', -breath * 0.4, Math.sin(time * 0.7) * 0.035, 0);
  }

  applyWalk(time, speed, locomotion = {}) {
    const speedScale = Math.min(1.5, Math.max(0.35, Number(speed) || 1));
    const forwardIntent = clampNumber(locomotion.forward, 1, -1, 1);
    const lateralIntent = clampNumber(locomotion.strafe, 0, -1, 1);
    const turnIntent = clampNumber(locomotion.turn, 0, -1, 1);
    const reverse = Math.max(0, -forwardIntent);
    const directionStrength = Math.min(1, Math.max(Math.abs(forwardIntent), Math.abs(lateralIntent), Math.abs(turnIntent) * 0.75));
    const strideDirection = forwardIntent < -0.15 ? -1 : 1;
    const t = time * (7.5 + speedScale * 1.4);
    const rawSwing = Math.sin(t);
    const rawCounter = Math.sin(t + Math.PI);
    const swing = rawSwing * this.tuning.walkSwing;
    const counter = rawCounter * this.tuning.walkSwing;
    const stride = 0.42 * this.tuning.walkStride;
    const knee = 0.5 * this.tuning.kneeLift;
    const foot = 0.32 * this.tuning.footRoll;
    const bounce = Math.abs(Math.sin(t)) * this.tuning.hipBounce;
    const sway = Math.sin(t) * this.tuning.bodyLean;
    const leftForward = Math.max(0, counter);
    const rightForward = Math.max(0, swing);
    const leftBack = Math.max(0, swing);
    const rightBack = Math.max(0, counter);
    const sideStep = lateralIntent * directionStrength;
    const turnLean = turnIntent * directionStrength;

    this.additiveRotate('hips', bounce * 0.035 * speedScale - reverse * 0.025, turnLean * 0.035, sway * 0.045 + sideStep * 0.08);
    this.additiveRotate('spine', -0.035 * this.tuning.bodyLean * speedScale + reverse * 0.06, -sway * 0.055 - turnLean * 0.08, -sway * 0.035 - sideStep * 0.12);
    this.additiveRotate('head', 0.02 * this.tuning.bodyLean * speedScale - reverse * 0.03, sway * 0.035 + turnLean * 0.09, sway * 0.025 + sideStep * 0.08);
    this.rotate('leftUpperArm', this.tuning.armX + swing * 0.34 * strideDirection + sideStep * 0.08, this.tuning.armY, this.tuning.armZ + sideStep * 0.12);
    this.rotate('rightUpperArm', this.tuning.armX + counter * 0.34 * strideDirection - sideStep * 0.08, -this.tuning.armY, -this.tuning.armZ + sideStep * 0.12);
    this.rotate('leftUpperLeg', strideDirection * (counter * stride + leftForward * 0.16), 0, -sway * 0.035 + sideStep * 0.16);
    this.rotate('rightUpperLeg', strideDirection * (swing * stride + rightForward * 0.16), 0, -sway * 0.035 + sideStep * 0.16);
    this.rotate('leftLowerLeg', leftForward * knee + leftBack * 0.14, 0, 0);
    this.rotate('rightLowerLeg', rightForward * knee + rightBack * 0.14, 0, 0);
    this.rotate('leftFoot', -leftForward * foot + leftBack * foot * 0.35, 0, sideStep * 0.08);
    this.rotate('rightFoot', -rightForward * foot + rightBack * foot * 0.35, 0, sideStep * 0.08);
  }

  applyAirborne(speed) {
    const brace = Math.min(1, 0.45 + Math.max(0, Number(speed) || 0) * 0.22);
    this.additiveRotate('spine', -0.08 * this.tuning.bodyLean * brace, 0, 0);
    this.additiveRotate('head', 0.05 * brace, 0, 0);
    this.additiveRotate('leftUpperArm', -0.28 * brace, 0, 0.28 * brace);
    this.additiveRotate('rightUpperArm', -0.28 * brace, 0, -0.28 * brace);
    this.rotate('leftUpperLeg', 0.24 * brace, 0, 0);
    this.rotate('rightUpperLeg', 0.24 * brace, 0, 0);
    this.rotate('leftLowerLeg', -0.18 * brace, 0, 0);
    this.rotate('rightLowerLeg', -0.18 * brace, 0, 0);
  }

  applyEmote(id, phase, beat) {
    if (id === 'wave') {
      this.rotate('rightUpperArm', -1.05, 0.25, -0.55);
      this.rotate('rightLowerArm', -0.45 + Math.sin(phase * Math.PI * 8) * 0.38, 0, -0.28);
    }
    if (id === 'clap') {
      this.rotate('leftUpperArm', -0.75, -0.35, 0.55);
      this.rotate('rightUpperArm', -0.75, 0.35, -0.55);
      this.rotate('leftLowerArm', -0.25, 0, 0.5 + beat * 0.28);
      this.rotate('rightLowerArm', -0.25, 0, -0.5 - beat * 0.28);
    }
    if (id === 'dance') {
      this.rotate('spine', 0, Math.sin(phase * Math.PI * 4) * 0.22, Math.sin(phase * Math.PI * 8) * 0.12);
      this.rotate('leftUpperArm', Math.sin(phase * Math.PI * 4) * 0.55, 0, 0.55);
      this.rotate('rightUpperArm', Math.cos(phase * Math.PI * 4) * 0.55, 0, -0.55);
    }
    if (id === 'point') {
      this.rotate('rightUpperArm', -0.82, 0.55, -0.42);
      this.rotate('rightLowerArm', -0.1, 0.2, -0.05);
      this.rotate('head', 0, 0.24, 0);
    }
    if (id === 'sit') {
      this.rotate('hips', -0.38, 0, 0);
      this.rotate('leftUpperLeg', -0.85, 0, 0);
      this.rotate('rightUpperLeg', -0.85, 0, 0);
      this.rotate('leftLowerLeg', 1.25, 0, 0);
      this.rotate('rightLowerLeg', 1.25, 0, 0);
    }
    if (id === 'jump') {
      this.rotate('leftUpperArm', -0.45, 0, 0.55);
      this.rotate('rightUpperArm', -0.45, 0, -0.55);
      this.rotate('leftUpperLeg', 0.26, 0, 0);
      this.rotate('rightUpperLeg', 0.26, 0, 0);
    }
  }

  applyPose(pose = {}, weight = 1, poseMask = null) {
    const poseWeight = clamp01(weight);
    const entries = Array.isArray(poseMask) && poseMask.length ? poseMask.map((key) => [key, pose[key]]) : Object.entries(pose);
    for (const [key, rotation] of entries) {
      if (!this.map[key] || !rotation) continue;
      if (!poseKeyActive(rotation) && !(Array.isArray(poseMask) && poseMask.includes(key))) continue;
      this.blendRotate(key, rotation.x || 0, rotation.y || 0, rotation.z || 0, poseWeight);
    }
  }

  rotate(key, x = 0, y = 0, z = 0) {
    const bone = this.map[key];
    if (!bone) return;
    TMP_EULER.set(x, y, z, 'XYZ');
    TMP_QUAT.setFromEuler(TMP_EULER);
    bone.quaternion.copy(this.rest.get(bone)).multiply(TMP_QUAT);
  }

  additiveRotate(key, x = 0, y = 0, z = 0) {
    const bone = this.map[key];
    if (!bone) return;
    TMP_EULER.set(x, y, z, 'XYZ');
    TMP_QUAT.setFromEuler(TMP_EULER);
    bone.quaternion.multiply(TMP_QUAT);
  }

  blendRotate(key, x = 0, y = 0, z = 0, weight = 1) {
    const bone = this.map[key];
    if (!bone) return;
    TMP_EULER.set(x, y, z, 'XYZ');
    TMP_QUAT.setFromEuler(TMP_EULER);
    TMP_TARGET_QUAT.copy(this.rest.get(bone)).multiply(TMP_QUAT);
    bone.quaternion.slerp(TMP_TARGET_QUAT, clamp01(weight));
  }

  bone(key) {
    return this.map[key] || null;
  }

  capturePose() {
    const pose = Object.fromEntries(RIG_BONE_KEYS.map((key) => [key, { x: 0, y: 0, z: 0 }]));
    const poseMask = [];
    let mappedCount = 0;
    for (const key of RIG_BONE_KEYS) {
      const bone = this.map[key];
      const rest = bone ? this.rest.get(bone) : null;
      if (!bone || !rest) continue;
      mappedCount += 1;
      TMP_QUAT.copy(rest).invert().multiply(bone.quaternion);
      TMP_EULER.setFromQuaternion(TMP_QUAT, 'XYZ');
      pose[key] = {
        x: clampNumber(TMP_EULER.x, 0, -1.75, 1.75),
        y: clampNumber(TMP_EULER.y, 0, -1.75, 1.75),
        z: clampNumber(TMP_EULER.z, 0, -1.75, 1.75)
      };
      if (poseKeyActiveWithEpsilon(pose[key], CAPTURE_EPSILON)) poseMask.push(key);
    }
    return {
      pose,
      poseMask,
      mappedCount
    };
  }

  setProfile(profile) {
    this.profile = normalizeProfile(profile);
    this.presetSource = 'edited';
    this.reset();
  }

  setTuning(patch = {}) {
    this.tuning = createTuning(this.tuning, patch);
    this.presetSource = 'edited';
  }

  resetToConfig() {
    this.profile = normalizeProfile(this.config.profile || 'relaxed');
    this.tuning = createTuning(this.config.tuning);
    this.manualBoneMap = normalizeBoneMap(this.config.boneMap);
    this.map = this.mapBones();
    this.presetSource = this.config.profile || this.config.tuning || this.config.boneMap ? 'manifest' : 'runtime-default';
    this.reset();
    this.refreshAxisHelpers();
  }

  setBoneMap(patch = {}) {
    const next = { ...this.manualBoneMap };
    for (const [key, value] of Object.entries(patch || {})) {
      if (!RIG_BONE_KEYS.includes(key)) continue;
      const clean = String(value || '').trim();
      if (clean) next[key] = clean.slice(0, 96);
      else delete next[key];
    }
    this.manualBoneMap = normalizeBoneMap(next);
    this.map = this.mapBones();
    this.presetSource = 'edited';
    this.reset();
    this.refreshAxisHelpers();
  }

  clearBoneMap() {
    this.manualBoneMap = {};
    this.map = this.mapBones();
    this.presetSource = 'edited';
    this.reset();
    this.refreshAxisHelpers();
  }

  markPresetSource(source) {
    this.presetSource = source;
  }

  toPreset() {
    return {
      version: RIG_SCHEMA_VERSION,
      profile: this.profile,
      tuning: { ...this.tuning },
      boneMap: { ...this.manualBoneMap }
    };
  }

  toggleSkeleton(root, visible) {
    if (!this.available) return null;
    if (!this.skeletonHelper) {
      this.skeletonHelper = new THREE.SkeletonHelper(this.scene);
      this.skeletonHelper.name = 'RigSkeletonHelper';
      this.skeletonHelper.visible = false;
      root.add(this.skeletonHelper);
    }
    this.skeletonHelper.visible = Boolean(visible);
    return this.skeletonHelper;
  }

  toggleAxes(visible) {
    this.axisVisible = Boolean(visible);
    if (!this.available) {
      this.axisVisible = false;
      this.clearAxisHelpers();
      return [];
    }
    if (this.axisVisible) this.refreshAxisHelpers(true);
    this.axisHelpers.forEach((helper) => {
      helper.visible = this.axisVisible;
    });
    return this.axisHelpers;
  }

  refreshAxisHelpers(force = false) {
    if (!this.axisVisible) return;
    const versionKey = RIG_BONE_KEYS.map((key) => `${key}:${this.map[key]?.uuid || '-'}`).join('|');
    if (!force && versionKey === this.axisVersionKey && this.axisHelpers.length) return;
    this.clearAxisHelpers();
    this.axisVersionKey = versionKey;
    const usedBones = new Set();
    for (const key of RIG_BONE_KEYS) {
      const bone = this.map[key];
      if (!bone || usedBones.has(bone)) continue;
      usedBones.add(bone);
      const helper = new THREE.AxesHelper(axisSizeForBone(key));
      helper.name = `RigAxisHelper:${key}`;
      helper.renderOrder = 990;
      helper.userData.rigAxisSlot = key;
      helper.userData.ignoreBounds = true;
      helper.traverse?.((object) => {
        if (object.material) {
          object.material.depthTest = false;
          object.material.depthWrite = false;
          object.material.transparent = true;
          object.material.opacity = 0.92;
        }
      });
      bone.add(helper);
      this.axisHelpers.push(helper);
    }
  }

  clearAxisHelpers() {
    this.axisHelpers.forEach((helper) => {
      helper.removeFromParent();
      disposeObject(helper);
    });
    this.axisHelpers = [];
    this.axisVersionKey = '';
  }

  toggleSkinWeights(visible) {
    return this.skinWeightOverlay.setVisible(visible);
  }

  dispose() {
    this.skinWeightOverlay.dispose();
    this.clearAxisHelpers();
    if (this.skeletonHelper) {
      this.skeletonHelper.removeFromParent();
      disposeObject(this.skeletonHelper);
      this.skeletonHelper = null;
    }
  }

  summary() {
    const mapped = Object.fromEntries(Object.entries(this.map).map(([key, bone]) => [key, bone?.name || null]));
    const required = ['hips', 'spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg'];
    const missingCoreBones = required.filter((key) => !this.map[key]);
    const warnings = [...this.skinStats.warnings];
    for (const [key, boneName] of Object.entries(this.invalidManualBoneMap || {})) {
      warnings.push(`Manual ${key} mapping points to missing bone: ${boneName}`);
    }
    if (!this.available) warnings.push('No bones detected. Whole-object pseudo emotes are used.');
    if (this.available && this.skinStats.skinnedMeshCount === 0) warnings.push('Bones exist but no skinned mesh was detected.');
    if (missingCoreBones.length) warnings.push(`Missing humanoid core bones: ${missingCoreBones.join(', ')}`);
    const mappedCount = RIG_BONE_KEYS.filter((key) => this.map[key]).length;
    return {
      type: this.available ? 'bone-rig' : 'static-mesh-pseudo-rig',
      profile: this.profile,
      tuning: { ...this.tuning },
      manualBoneMap: { ...this.manualBoneMap },
      mapSources: { ...this.mapSources },
      presetSource: this.presetSource,
      boneCount: this.bones.length,
      mappedBoneCount: mappedCount,
      mappingCoverage: Number((mappedCount / RIG_BONE_KEYS.length).toFixed(2)),
      skinnedMeshCount: this.skinStats.skinnedMeshCount,
      meshCount: this.skinStats.meshCount,
      morphTargetCount: this.skinStats.morphTargetCount,
      skinStats: this.skinStats,
      warnings,
      capabilities: {
        boneAnimation: this.available,
        skinning: this.skinStats.skinnedMeshCount > 0,
        morphTargets: this.skinStats.morphTargetCount > 0
      },
      axisOverlay: {
        visible: this.axisVisible,
        helperCount: this.axisHelpers.length,
        slots: this.axisHelpers.map((helper) => helper.userData.rigAxisSlot)
      },
      skinWeightOverlay: this.skinWeightOverlay.summary(),
      animationReady: this.available && this.skinStats.skinnedMeshCount > 0,
      missingCoreBones,
      mapped,
      boneNames: this.bones.map((bone) => bone.name).slice(0, 96)
    };
  }
}

function axisSizeForBone(key) {
  if (key === 'hips' || key === 'spine' || key === 'head') return 0.11;
  if (key.includes('Hand') || key.includes('Foot')) return 0.075;
  return 0.09;
}

function disposeObject(object) {
  object.traverse?.((child) => {
    child.geometry?.dispose?.();
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    materials.forEach((material) => material?.dispose?.());
  });
}

function collectBones(root) {
  const bones = [];
  root.traverse((object) => {
    if (object.isBone) bones.push(object);
  });
  return bones;
}

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function tokenizeName(name) {
  return String(name || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function detectSide(name) {
  const compact = normalizeName(name);
  const tokens = tokenizeName(name);
  if (tokens.includes('left') || tokens.includes('l') || compact.includes('left')) return 'left';
  if (tokens.includes('right') || tokens.includes('r') || compact.includes('right')) return 'right';
  if (compact.length > 2 && compact.endsWith('l')) return 'left';
  if (compact.length > 2 && compact.endsWith('r')) return 'right';
  return null;
}

function matchesTerm(term, info) {
  const normalized = normalizeName(term);
  if (normalized === 'left' || normalized === 'l') return info.side === 'left';
  if (normalized === 'right' || normalized === 'r') return info.side === 'right';
  return info.compact.includes(normalized) || info.tokens.includes(normalized);
}

function mergeBoneDefs(base, aliases = {}) {
  const merged = Object.fromEntries(Object.entries(base).map(([key, value]) => [key, [...value]]));
  for (const [key, value] of Object.entries(aliases || {})) {
    if (!RIG_BONE_KEYS.includes(key)) continue;
    const entries = normalizeBoneCandidates(value);
    merged[key] = [...(entries || []), ...(merged[key] || [])].filter(Boolean);
  }
  return merged;
}

function normalizeBoneCandidates(value) {
  if (!Array.isArray(value)) return [[String(value)]];
  if (!Array.isArray(value[0])) return [value.map(String)];
  return value.map((candidate) => candidate.map(String));
}

function inspectSkin(root) {
  const stats = {
    meshCount: 0,
    skinnedMeshCount: 0,
    morphTargetCount: 0,
    totalVertices: 0,
    totalTriangles: 0,
    skinnedVertices: 0,
    zeroInfluenceVertices: 0,
    maxInfluencesPerVertex: 0,
    averageInfluencesPerVertex: 0,
    textureCount: 0,
    textureSizes: [],
    meshes: [],
    warnings: []
  };
  const textures = new Map();
  let influenceSamples = 0;
  let influenceTotal = 0;
  root.traverse((object) => {
    if (!object.isMesh || object.userData?.ignoreBounds) return;
    stats.meshCount += 1;
    const geometry = object.geometry;
    const vertices = geometry?.getAttribute('position')?.count || 0;
    const triangles = geometry?.getIndex()?.count ? geometry.getIndex().count / 3 : vertices / 3;
    const meshInfo = {
      name: object.name || 'mesh',
      type: object.isSkinnedMesh ? 'SkinnedMesh' : 'Mesh',
      vertices,
      triangles: Math.round(triangles),
      bones: object.skeleton?.bones?.length || 0,
      zeroInfluenceVertices: 0,
      maxInfluencesPerVertex: 0,
      averageInfluencesPerVertex: 0
    };
    stats.totalVertices += vertices;
    stats.totalTriangles += triangles;
    collectMaterialTextures(object.material, textures);
    if (object.isSkinnedMesh) {
      stats.skinnedMeshCount += 1;
      stats.skinnedVertices += vertices;
      const influenceInfo = inspectInfluences(geometry);
      Object.assign(meshInfo, influenceInfo);
      stats.zeroInfluenceVertices += influenceInfo.zeroInfluenceVertices;
      stats.maxInfluencesPerVertex = Math.max(stats.maxInfluencesPerVertex, influenceInfo.maxInfluencesPerVertex);
      influenceSamples += influenceInfo.vertexCount;
      influenceTotal += influenceInfo.influenceTotal;
    }
    if (object.morphTargetDictionary) {
      stats.morphTargetCount += Object.keys(object.morphTargetDictionary).length;
    }
    stats.meshes.push(meshInfo);
  });
  stats.totalTriangles = Math.round(stats.totalTriangles);
  stats.averageInfluencesPerVertex = influenceSamples ? Number((influenceTotal / influenceSamples).toFixed(2)) : 0;
  stats.textureCount = textures.size;
  stats.textureSizes = [...textures.values()].sort();
  if (stats.meshCount === 0) stats.warnings.push('No renderable mesh was detected.');
  if (stats.meshCount > 0 && stats.skinnedMeshCount === 0) stats.warnings.push('Static mesh avatar; procedural whole-object fallback will be used.');
  if (stats.zeroInfluenceVertices > 0) stats.warnings.push(`${stats.zeroInfluenceVertices} skinned vertices have zero weight.`);
  return stats;
}

function inspectInfluences(geometry) {
  const skinWeight = geometry?.getAttribute('skinWeight');
  const vertexCount = skinWeight?.count || 0;
  let zeroInfluenceVertices = 0;
  let maxInfluencesPerVertex = 0;
  let influenceTotal = 0;
  if (!skinWeight) {
    return {
      vertexCount,
      zeroInfluenceVertices,
      maxInfluencesPerVertex,
      averageInfluencesPerVertex: 0,
      influenceTotal
    };
  }
  for (let i = 0; i < skinWeight.count; i += 1) {
    let influences = 0;
    for (let axis = 0; axis < skinWeight.itemSize; axis += 1) {
      if (skinWeight.getComponent(i, axis) > 0.0001) influences += 1;
    }
    if (influences === 0) zeroInfluenceVertices += 1;
    maxInfluencesPerVertex = Math.max(maxInfluencesPerVertex, influences);
    influenceTotal += influences;
  }
  return {
    vertexCount,
    zeroInfluenceVertices,
    maxInfluencesPerVertex,
    averageInfluencesPerVertex: vertexCount ? Number((influenceTotal / vertexCount).toFixed(2)) : 0,
    influenceTotal
  };
}

function collectMaterialTextures(material, textures) {
  const materials = Array.isArray(material) ? material : [material];
  for (const item of materials) {
    if (!item) continue;
    for (const value of Object.values(item)) {
      if (!value?.isTexture) continue;
      const image = value.image;
      const size = image?.width && image?.height ? `${image.width}x${image.height}` : 'unknown';
      textures.set(value.uuid, size);
    }
  }
}

function normalizeProfile(profile) {
  return ['rest', 'a-pose', 'relaxed'].includes(profile) ? profile : 'relaxed';
}

export function normalizeRigTuning(...patches) {
  return createTuning(...patches);
}

function createTuning(...patches) {
  const tuning = { ...DEFAULT_RIG_TUNING };
  for (const patch of patches) {
    for (const [key, [min, max]] of Object.entries(RIG_TUNING_LIMITS)) {
      tuning[key] = clampNumber(patch?.[key], tuning[key], min, max);
    }
  }
  return tuning;
}

function blendTuning(from, to, weight = 1) {
  const amount = clamp01(weight);
  const blended = {};
  for (const key of Object.keys(DEFAULT_RIG_TUNING)) {
    const a = Number(from?.[key]);
    const b = Number(to?.[key]);
    const fallback = DEFAULT_RIG_TUNING[key];
    blended[key] = lerp(Number.isFinite(a) ? a : fallback, Number.isFinite(b) ? b : fallback, amount);
  }
  return createTuning(blended);
}

function poseKeyActive(rotation = {}) {
  return Math.abs(Number(rotation.x) || 0) > 0.001 || Math.abs(Number(rotation.y) || 0) > 0.001 || Math.abs(Number(rotation.z) || 0) > 0.001;
}

function poseKeyActiveWithEpsilon(rotation = {}, epsilon = 0.001) {
  return (
    Math.abs(Number(rotation.x) || 0) > epsilon ||
    Math.abs(Number(rotation.y) || 0) > epsilon ||
    Math.abs(Number(rotation.z) || 0) > epsilon
  );
}

function lerp(a, b, amount) {
  return a + (b - a) * amount;
}

export function normalizeBoneMap(map = {}) {
  const normalized = {};
  for (const key of RIG_BONE_KEYS) {
    const value = String(map?.[key] || '').trim();
    if (value) normalized[key] = value.slice(0, 96);
  }
  return normalized;
}

function clamp01(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(0, Math.min(1, number));
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
