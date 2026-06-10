import * as THREE from 'three';

const TMP_EULER = new THREE.Euler();
const TMP_QUAT = new THREE.Quaternion();

export class RigController {
  constructor(scene) {
    this.scene = scene;
    this.bones = collectBones(scene);
    this.map = this.mapBones();
    this.rest = new Map(this.bones.map((bone) => [bone, bone.quaternion.clone()]));
    this.available = this.bones.length > 0;
    this.profile = 'relaxed';
    this.tuning = {
      armDrop: 1,
      armX: 0.15,
      armY: 0.95,
      armZ: 0.45,
      walkSwing: 1,
      idle: 1
    };
    this.skeletonHelper = null;
    this.skinStats = inspectSkin(scene);
  }

  mapBones() {
    const map = {};
    const defs = {
      hips: [['hip'], ['pelvis']],
      spine: [['spine'], ['chest']],
      head: [['head']],
      leftUpperArm: [['upper', 'arm', 'left'], ['upperarm', 'l'], ['bipl', 'upperarm']],
      rightUpperArm: [['upper', 'arm', 'right'], ['upperarm', 'r'], ['bipr', 'upperarm']],
      leftLowerArm: [['lower', 'arm', 'left'], ['forearm', 'left'], ['lowerarm', 'l'], ['bipl', 'lowerarm']],
      rightLowerArm: [['lower', 'arm', 'right'], ['forearm', 'right'], ['lowerarm', 'r'], ['bipr', 'lowerarm']],
      leftHand: [['hand', 'left'], ['bipl', 'hand']],
      rightHand: [['hand', 'right'], ['bipr', 'hand']],
      leftUpperLeg: [['upper', 'leg', 'left'], ['upperleg', 'l'], ['thigh', 'left'], ['thigh', 'l'], ['bipl', 'upperleg']],
      rightUpperLeg: [['upper', 'leg', 'right'], ['upperleg', 'r'], ['thigh', 'right'], ['thigh', 'r'], ['bipr', 'upperleg']],
      leftLowerLeg: [['lower', 'leg', 'left'], ['lowerleg', 'l'], ['calf', 'left'], ['calf', 'l'], ['bipl', 'lowerleg']],
      rightLowerLeg: [['lower', 'leg', 'right'], ['lowerleg', 'r'], ['calf', 'right'], ['calf', 'r'], ['bipr', 'lowerleg']],
      leftFoot: [['foot', 'left'], ['foot', 'l'], ['bipl', 'foot']],
      rightFoot: [['foot', 'right'], ['foot', 'r'], ['bipr', 'foot']]
    };
    for (const [key, candidates] of Object.entries(defs)) {
      map[key] = this.findBone(candidates);
    }
    return map;
  }

  findBone(candidates) {
    const normalized = this.bones.map((bone) => ({
      bone,
      name: normalizeName(bone.name),
      raw: bone.name.toLowerCase()
    }));
    for (const terms of candidates) {
      const found = normalized.find(({ name, raw }) =>
        terms.every((term) => name.includes(term) || raw.includes(term))
      );
      if (found) return found.bone;
    }
    return null;
  }

  reset() {
    for (const bone of this.bones) {
      bone.quaternion.copy(this.rest.get(bone));
    }
  }

  apply(time, locomotion, emote) {
    if (!this.available) return;
    if (this.profile === 'relaxed') this.applyReadableRestPose();
    if (this.profile === 'a-pose') this.applyAPose();
    this.applyIdle(time);
    if (locomotion?.moving) this.applyWalk(time, locomotion.speed || 1);
    if (emote?.id) this.applyEmote(emote.id, emote.phase, emote.beat);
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

  applyWalk(time, speed) {
    const t = time * (7.5 + speed * 1.4);
    const swing = Math.sin(t) * this.tuning.walkSwing;
    const counter = Math.sin(t + Math.PI) * this.tuning.walkSwing;
    this.rotate('leftUpperArm', this.tuning.armX + swing * 0.34, this.tuning.armY, this.tuning.armZ);
    this.rotate('rightUpperArm', this.tuning.armX + counter * 0.34, -this.tuning.armY, -this.tuning.armZ);
    this.rotate('leftUpperLeg', counter * 0.42, 0, 0);
    this.rotate('rightUpperLeg', swing * 0.42, 0, 0);
    this.rotate('leftLowerLeg', Math.max(0, swing) * 0.42, 0, 0);
    this.rotate('rightLowerLeg', Math.max(0, counter) * 0.42, 0, 0);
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

  rotate(key, x = 0, y = 0, z = 0) {
    const bone = this.map[key];
    if (!bone) return;
    TMP_EULER.set(x, y, z, 'XYZ');
    TMP_QUAT.setFromEuler(TMP_EULER);
    bone.quaternion.copy(this.rest.get(bone)).multiply(TMP_QUAT);
  }

  setProfile(profile) {
    this.profile = ['rest', 'a-pose', 'relaxed'].includes(profile) ? profile : 'relaxed';
    this.reset();
  }

  setTuning(patch = {}) {
    this.tuning = {
      armDrop: clampNumber(patch.armDrop, this.tuning.armDrop, -2, 2),
      armX: clampNumber(patch.armX, this.tuning.armX, -2, 2),
      armY: clampNumber(patch.armY, this.tuning.armY, -2, 2),
      armZ: clampNumber(patch.armZ, this.tuning.armZ, -2, 2),
      walkSwing: clampNumber(patch.walkSwing, this.tuning.walkSwing, 0, 2),
      idle: clampNumber(patch.idle, this.tuning.idle, 0, 2)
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

  summary() {
    const mapped = Object.fromEntries(Object.entries(this.map).map(([key, bone]) => [key, bone?.name || null]));
    const required = ['hips', 'spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg'];
    return {
      type: this.available ? 'bone-rig' : 'static-mesh-pseudo-rig',
      profile: this.profile,
      tuning: { ...this.tuning },
      boneCount: this.bones.length,
      skinnedMeshCount: this.skinStats.skinnedMeshCount,
      meshCount: this.skinStats.meshCount,
      morphTargetCount: this.skinStats.morphTargetCount,
      animationReady: this.available && this.skinStats.skinnedMeshCount > 0,
      missingCoreBones: required.filter((key) => !this.map[key]),
      mapped,
      boneNames: this.bones.map((bone) => bone.name).slice(0, 96)
    };
  }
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

function inspectSkin(root) {
  const stats = {
    meshCount: 0,
    skinnedMeshCount: 0,
    morphTargetCount: 0
  };
  root.traverse((object) => {
    if (object.isMesh) stats.meshCount += 1;
    if (object.isSkinnedMesh) stats.skinnedMeshCount += 1;
    if (object.morphTargetDictionary) {
      stats.morphTargetCount += Object.keys(object.morphTargetDictionary).length;
    }
  });
  return stats;
}

function clampNumber(value, fallback, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, number));
}
