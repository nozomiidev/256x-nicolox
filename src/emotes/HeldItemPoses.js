import { solveIKPose } from './PoseIK.js';

export const HELD_ITEM_POSE_PRESETS = [
  {
    id: 'coin-show',
    heldItemId: 'coin',
    label: 'Coin show',
    actionName: 'Coin show',
    effect: 'coin',
    bubble: 'Got one',
    ik: { limb: 'rightArm', reach: 0.58, height: 0.08, side: 0.52, bend: 0.62 },
    root: { y: 0.04, rotY: 0.24, rotZ: -0.06 },
    pose: {
      head: { x: 0.03, y: 0.22, z: 0.02 },
      spine: { x: -0.08, y: 0.16, z: -0.05 },
      leftUpperArm: { x: -0.25, y: -0.12, z: 0.2 },
      leftLowerArm: { x: -0.38, y: -0.04, z: 0.16 }
    },
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm'],
    clip: {
      duration: 1.25,
      frames: [
        {
          time: 0,
          interpolation: 'ease-out',
          root: { y: 0.02, rotY: -0.12, rotZ: 0.03 },
          ik: { limb: 'rightArm', reach: 0.36, height: -0.12, side: 0.24, bend: 0.7 },
          pose: { head: { x: 0.08, y: 0.05, z: 0 }, spine: { x: 0.08, y: -0.08, z: 0.04 } }
        },
        {
          time: 0.35,
          interpolation: 'smooth',
          event: true
        },
        {
          time: 0.78,
          interpolation: 'ease-out',
          root: { y: 0.06, z: 0.06, rotY: 0.5, rotZ: -0.08 },
          ik: { limb: 'rightArm', reach: 0.78, height: 0.22, side: 0.56, bend: 0.32 },
          pose: { head: { x: -0.04, y: 0.3, z: 0.04 }, spine: { x: -0.04, y: 0.22, z: -0.04 } }
        },
        {
          time: 1.25,
          interpolation: 'smooth',
          neutral: true
        }
      ]
    }
  },
  {
    id: 'wand-cast',
    heldItemId: 'wand',
    label: 'Wand cast',
    actionName: 'Wand cast',
    effect: 'equip',
    bubble: 'Cast!',
    ik: { limb: 'rightArm', reach: 0.9, height: 0.34, side: 0.3, bend: 0.24 },
    root: { y: 0.05, rotY: -0.18, rotZ: 0.08 },
    pose: {
      head: { x: -0.02, y: -0.16, z: 0.02 },
      spine: { x: -0.12, y: -0.08, z: 0.1 },
      leftUpperArm: { x: -0.48, y: -0.28, z: 0.28 },
      leftLowerArm: { x: -0.42, y: 0.08, z: 0.26 }
    },
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm'],
    clip: {
      duration: 1.45,
      frames: [
        {
          time: 0,
          interpolation: 'ease-out',
          root: { y: -0.02, rotY: 0.22, rotZ: -0.08 },
          ik: { limb: 'rightArm', reach: 0.42, height: -0.16, side: 0.12, bend: 0.82 },
          pose: { head: { x: 0.1, y: 0.08, z: -0.02 }, spine: { x: 0.12, y: 0.1, z: -0.08 } }
        },
        {
          time: 0.5,
          interpolation: 'smooth',
          event: true
        },
        {
          time: 0.92,
          interpolation: 'ease-out',
          root: { y: 0.1, z: 0.08, rotY: -0.42, rotZ: 0.15, scale: 1.04 },
          ik: { limb: 'rightArm', reach: 1, height: 0.52, side: 0.48, bend: 0.08 },
          pose: {
            head: { x: -0.06, y: -0.28, z: 0.04 },
            spine: { x: -0.16, y: -0.18, z: 0.16 },
            leftUpperArm: { x: -0.62, y: -0.36, z: 0.3 },
            leftLowerArm: { x: -0.52, y: 0.1, z: 0.3 }
          }
        },
        {
          time: 1.45,
          interpolation: 'smooth',
          neutral: true
        }
      ]
    }
  },
  {
    id: 'tile-present',
    heldItemId: 'tile',
    label: 'Tile present',
    actionName: 'Tile present',
    effect: 'prop',
    bubble: 'Nicolox tile',
    ik: { limb: 'rightArm', reach: 0.52, height: -0.22, side: 0.18, bend: 0.74 },
    root: { y: -0.02, z: 0.08, rotY: 0.02, rotZ: -0.03 },
    pose: {
      head: { x: 0.08, y: 0, z: 0 },
      spine: { x: 0.14, y: 0, z: -0.03 },
      leftUpperArm: { x: -0.36, y: -0.22, z: -0.22 },
      leftLowerArm: { x: -0.66, y: -0.12, z: -0.16 },
      leftHand: { x: 0.06, y: -0.12, z: 0.12 }
    },
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm', 'leftHand'],
    clip: {
      duration: 1.5,
      frames: [
        {
          time: 0,
          interpolation: 'ease-out',
          root: { y: 0.02, z: -0.04, rotY: -0.1 },
          ik: { limb: 'rightArm', reach: 0.34, height: -0.08, side: 0.08, bend: 0.8 },
          pose: { head: { x: 0.06, y: -0.06, z: 0 }, spine: { x: 0.06, y: -0.04, z: 0.02 } }
        },
        {
          time: 0.42,
          interpolation: 'hold',
          event: true
        },
        {
          time: 0.88,
          interpolation: 'ease-out',
          root: { y: -0.04, z: 0.12, rotY: 0.04, rotZ: -0.04, scale: 0.98 },
          ik: { limb: 'rightArm', reach: 0.58, height: -0.28, side: 0.08, bend: 0.86 },
          pose: {
            head: { x: 0.12, y: 0.04, z: 0 },
            spine: { x: 0.2, y: 0.02, z: -0.04 },
            leftUpperArm: { x: -0.46, y: -0.24, z: -0.3 },
            leftLowerArm: { x: -0.8, y: -0.16, z: -0.2 },
            leftHand: { x: 0.08, y: -0.14, z: 0.14 }
          }
        },
        {
          time: 1.5,
          interpolation: 'smooth',
          neutral: true
        }
      ]
    }
  },
  {
    id: 'brush-rig',
    heldItemId: 'brush',
    label: 'Rig brush',
    actionName: 'Rig brush',
    effect: 'motion',
    bubble: 'Rig paint',
    ik: { limb: 'rightArm', reach: 0.72, height: -0.08, side: 0.32, bend: 0.58 },
    root: { y: 0.02, z: -0.04, rotY: 0.32, rotZ: -0.1 },
    pose: {
      head: { x: 0.02, y: 0.24, z: 0.03 },
      spine: { x: 0.04, y: 0.2, z: -0.12 },
      leftUpperArm: { x: -0.3, y: -0.16, z: 0.24 },
      leftLowerArm: { x: -0.54, y: 0.04, z: 0.2 }
    },
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm'],
    clip: {
      duration: 1.65,
      frames: [
        {
          time: 0,
          interpolation: 'ease-out',
          root: { y: 0.02, z: -0.08, rotY: -0.24, rotZ: 0.06 },
          ik: { limb: 'rightArm', reach: 0.5, height: -0.12, side: -0.08, bend: 0.72 },
          pose: { head: { x: 0.04, y: -0.18, z: 0 }, spine: { x: 0.04, y: -0.16, z: 0.08 } }
        },
        {
          time: 0.42,
          interpolation: 'linear',
          event: true
        },
        {
          time: 0.82,
          interpolation: 'linear',
          root: { y: 0.02, z: 0.02, rotY: 0.34, rotZ: -0.12 },
          ik: { limb: 'rightArm', reach: 0.76, height: -0.18, side: 0.42, bend: 0.46 },
          pose: {
            head: { x: 0.02, y: 0.28, z: 0.02 },
            spine: { x: 0.04, y: 0.22, z: -0.14 },
            leftUpperArm: { x: -0.28, y: -0.1, z: 0.26 },
            leftLowerArm: { x: -0.5, y: 0.08, z: 0.22 }
          }
        },
        {
          time: 1.2,
          interpolation: 'ease-out',
          root: { y: 0.05, z: 0.08, rotY: 0.52, rotZ: -0.08 },
          ik: { limb: 'rightArm', reach: 0.68, height: 0.08, side: 0.3, bend: 0.38 },
          pose: { head: { x: -0.02, y: 0.3, z: 0.03 }, spine: { x: -0.02, y: 0.24, z: -0.1 } }
        },
        {
          time: 1.65,
          interpolation: 'smooth',
          neutral: true
        }
      ]
    }
  }
];

export function getHeldItemPosePreset(heldItemId) {
  return HELD_ITEM_POSE_PRESETS.find((preset) => preset.heldItemId === heldItemId || preset.id === heldItemId) || null;
}

export function createHeldItemActionMotion(heldItemId) {
  const preset = getHeldItemPosePreset(heldItemId);
  if (!preset?.clip?.frames?.length) return null;
  const actionMask = actionPoseMask(preset);
  const frames = preset.clip.frames.map((frame) => createFrameFromPosePreset(preset, frame, actionMask));
  return {
    version: 1,
    id: `${preset.heldItemId}-action-clip`,
    name: `${preset.actionName || preset.label} clip`,
    duration: preset.clip.duration || frames[frames.length - 1]?.time || 1.25,
    loop: false,
    transition: { fadeIn: 0.08, fadeOut: 0.18 },
    frames
  };
}

function createFrameFromPosePreset(preset, frame = {}, actionMask = []) {
  const posePatch = frame.neutral ? {} : mergePosePatch(preset.pose, frame.pose);
  const ik = frame.neutral ? null : { ...(preset.ik || {}), ...(frame.ik || {}) };
  const result = ik ? solveIKPose({ pose: mergePosePatch(null, posePatch), ...ik }) : { pose: mergePosePatch(null, posePatch), poseMask: [] };
  const poseMask = frame.neutral
    ? actionMask
    : [...new Set([...actionMask, ...(preset.poseMask || []), ...(frame.poseMask || []), ...(result.poseMask || []), ...activePoseKeys(result.pose)])];
  return {
    time: frame.time || 0,
    profile: frame.profile || 'relaxed',
    interpolation: frame.interpolation || 'smooth',
    event: frame.event
      ? {
          effect: preset.effect || 'motion',
          bubble: preset.bubble || ''
        }
      : { effect: 'none', bubble: '' },
    root: frame.neutral ? { ...DEFAULT_ROOT } : { ...DEFAULT_ROOT, ...(preset.root || {}), ...(frame.root || {}) },
    pose: result.pose,
    poseMask,
    tuning: {
      armDrop: 1,
      armX: 0.08,
      armY: 1.08,
      armZ: 0.62,
      walkSwing: 0.35,
      walkStride: 0.45,
      kneeLift: 0.55,
      footRoll: 0.55,
      hipBounce: 0.9,
      bodyLean: 0.75,
      idle: 0.8,
      ...(frame.tuning || {})
    }
  };
}

function actionPoseMask(preset) {
  const masks = new Set([...(preset.poseMask || [])]);
  if (preset.ik) {
    const result = solveIKPose({ pose: mergePosePatch(null, preset.pose), ...preset.ik });
    (result.poseMask || []).forEach((key) => masks.add(key));
    activePoseKeys(result.pose).forEach((key) => masks.add(key));
  }
  return [...masks];
}

function mergePosePatch(basePose = null, patchPose = {}) {
  const pose = {};
  for (const key of POSE_KEYS) {
    pose[key] = {
      x: Number(basePose?.[key]?.x) || 0,
      y: Number(basePose?.[key]?.y) || 0,
      z: Number(basePose?.[key]?.z) || 0
    };
    if (!patchPose?.[key]) continue;
    for (const axis of ['x', 'y', 'z']) {
      if (patchPose[key][axis] !== undefined) pose[key][axis] = Number(patchPose[key][axis]) || 0;
    }
  }
  return pose;
}

function activePoseKeys(pose = {}) {
  return POSE_KEYS.filter((key) => {
    const rotation = pose?.[key] || {};
    return ['x', 'y', 'z'].some((axis) => Math.abs(Number(rotation[axis]) || 0) > 0.001);
  });
}

const DEFAULT_ROOT = {
  x: 0,
  y: 0,
  z: 0,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  scale: 1
};

const POSE_KEYS = [
  'hips',
  'spine',
  'head',
  'leftUpperArm',
  'leftLowerArm',
  'leftHand',
  'rightUpperArm',
  'rightLowerArm',
  'rightHand',
  'leftUpperLeg',
  'leftLowerLeg',
  'leftFoot',
  'rightUpperLeg',
  'rightLowerLeg',
  'rightFoot'
];
