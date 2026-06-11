import { DEFAULT_ROOT_POSE, MOTION_POSE_KEYS, normalizeMotion } from './MotionStudio.js';

const ZERO_POSE = Object.fromEntries(MOTION_POSE_KEYS.map((key) => [key, { x: 0, y: 0, z: 0 }]));

const LOCOMOTION_TUNING = {
  armDrop: 0.28,
  armX: 0.08,
  armY: 0.46,
  armZ: 0.16,
  walkSwing: 0.95,
  walkStride: 1,
  kneeLift: 0.95,
  footRoll: 0.9,
  hipBounce: 1,
  bodyLean: 1,
  idle: 0.45
};

export const LOCOMOTION_MOTION_IDS = ['walk-loop', 'run-loop', 'jump-arc', 'land-settle', 'turn-180'];

export const LOCOMOTION_MOTION_LABELS = {
  'walk-loop': 'Walk loop',
  'run-loop': 'Run loop',
  'jump-arc': 'Jump arc',
  'land-settle': 'Land settle',
  'turn-180': 'Turn 180'
};

export function locomotionMotionForTemplate(id) {
  const factory = MOTIONS[id];
  return factory ? normalizeMotion(factory()) : null;
}

export function locomotionMotionCatalog() {
  return LOCOMOTION_MOTION_IDS.map((id) => locomotionMotionForTemplate(id)).filter(Boolean);
}

const MOTIONS = {
  'walk-loop': () =>
    motion('template-walk-loop', 'Template Walk Loop', 1.2, true, [
      frame(0, root({ z: 0, y: 0.02, rotZ: 0.03 }), pose({
        leftUpperArm: { x: -0.2, z: 0.18 },
        rightUpperArm: { x: 0.22, z: -0.18 },
        leftUpperLeg: { x: -0.34 },
        rightUpperLeg: { x: 0.36 },
        rightLowerLeg: { x: 0.28 },
        rightFoot: { x: -0.14 },
        spine: { x: -0.03, y: -0.04 },
        head: { y: 0.03 }
      }), 'smooth', ['leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'spine', 'head']),
      frame(0.3, root({ z: -0.12, y: 0.08, rotZ: -0.04 }), pose({
        leftUpperLeg: { x: 0.04 },
        rightUpperLeg: { x: 0.1 },
        leftLowerLeg: { x: 0.22 },
        rightLowerLeg: { x: 0.08 },
        leftFoot: { x: -0.1 },
        rightFoot: { x: 0.12 },
        spine: { x: -0.04 }
      }), 'linear', ['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot', 'spine']),
      frame(0.6, root({ z: -0.24, y: 0.02, rotZ: -0.03 }), pose({
        leftUpperArm: { x: 0.22, z: 0.18 },
        rightUpperArm: { x: -0.2, z: -0.18 },
        leftUpperLeg: { x: 0.36 },
        rightUpperLeg: { x: -0.34 },
        leftLowerLeg: { x: 0.28 },
        leftFoot: { x: -0.14 },
        spine: { x: -0.03, y: 0.04 },
        head: { y: -0.03 }
      }), 'smooth', ['leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'leftFoot', 'spine', 'head']),
      frame(0.9, root({ z: -0.36, y: 0.08, rotZ: 0.04 }), pose({
        leftUpperLeg: { x: 0.1 },
        rightUpperLeg: { x: 0.04 },
        leftLowerLeg: { x: 0.08 },
        rightLowerLeg: { x: 0.22 },
        leftFoot: { x: 0.12 },
        rightFoot: { x: -0.1 },
        spine: { x: -0.04 }
      }), 'linear', ['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot', 'spine']),
      frame(1.2, root({ z: -0.48, y: 0.02, rotZ: 0.03 }), pose({
        leftUpperArm: { x: -0.2, z: 0.18 },
        rightUpperArm: { x: 0.22, z: -0.18 },
        leftUpperLeg: { x: -0.34 },
        rightUpperLeg: { x: 0.36 },
        rightLowerLeg: { x: 0.28 },
        rightFoot: { x: -0.14 },
        spine: { x: -0.03, y: -0.04 },
        head: { y: 0.03 }
      }), 'smooth', ['leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'spine', 'head'])
    ]),
  'run-loop': () =>
    motion('template-run-loop', 'Template Run Loop', 0.82, true, [
      frame(0, root({ z: 0, y: 0.04, rotX: -0.08, rotZ: 0.08, scale: 1.02 }), pose({
        spine: { x: -0.12, y: -0.08 },
        head: { x: 0.06, y: 0.04 },
        leftUpperArm: { x: -0.52, z: 0.28 },
        rightUpperArm: { x: 0.42, z: -0.3 },
        leftUpperLeg: { x: -0.68 },
        rightUpperLeg: { x: 0.72 },
        rightLowerLeg: { x: 0.58 },
        rightFoot: { x: -0.24 }
      }), 'smooth', ['spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot']),
      frame(0.2, root({ z: -0.2, y: 0.18, rotX: -0.1, scale: 1.04 }), pose({
        leftUpperLeg: { x: 0.24 },
        rightUpperLeg: { x: 0.12 },
        leftLowerLeg: { x: 0.62 },
        rightLowerLeg: { x: 0.16 },
        leftFoot: { x: -0.18 },
        spine: { x: -0.16 }
      }), 'linear', ['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'spine']),
      frame(0.41, root({ z: -0.42, y: 0.04, rotX: -0.08, rotZ: -0.08, scale: 1.02 }), pose({
        spine: { x: -0.12, y: 0.08 },
        head: { x: 0.06, y: -0.04 },
        leftUpperArm: { x: 0.42, z: 0.3 },
        rightUpperArm: { x: -0.52, z: -0.28 },
        leftUpperLeg: { x: 0.72 },
        rightUpperLeg: { x: -0.68 },
        leftLowerLeg: { x: 0.58 },
        leftFoot: { x: -0.24 }
      }), 'smooth', ['spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'leftFoot']),
      frame(0.61, root({ z: -0.62, y: 0.18, rotX: -0.1, scale: 1.04 }), pose({
        leftUpperLeg: { x: 0.12 },
        rightUpperLeg: { x: 0.24 },
        leftLowerLeg: { x: 0.16 },
        rightLowerLeg: { x: 0.62 },
        rightFoot: { x: -0.18 },
        spine: { x: -0.16 }
      }), 'linear', ['leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'rightFoot', 'spine']),
      frame(0.82, root({ z: -0.84, y: 0.04, rotX: -0.08, rotZ: 0.08, scale: 1.02 }), pose({
        spine: { x: -0.12, y: -0.08 },
        head: { x: 0.06, y: 0.04 },
        leftUpperArm: { x: -0.52, z: 0.28 },
        rightUpperArm: { x: 0.42, z: -0.3 },
        leftUpperLeg: { x: -0.68 },
        rightUpperLeg: { x: 0.72 },
        rightLowerLeg: { x: 0.58 },
        rightFoot: { x: -0.24 }
      }), 'smooth', ['spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg', 'rightLowerLeg', 'rightFoot'])
    ]),
  'jump-arc': () =>
    motion('template-jump-arc', 'Template Jump Arc', 1.15, false, [
      frame(0, root({ y: -0.12, scale: 0.94 }), pose({
        spine: { x: -0.12 },
        leftUpperLeg: { x: 0.52 },
        rightUpperLeg: { x: 0.52 },
        leftLowerLeg: { x: -0.24 },
        rightLowerLeg: { x: -0.24 },
        leftUpperArm: { x: 0.42, z: 0.4 },
        rightUpperArm: { x: 0.42, z: -0.4 }
      }), 'ease-out', ['spine', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm'], { effect: 'impact', bubble: '' }),
      frame(0.32, root({ y: 0.52, z: -0.12, rotX: -0.08, scale: 1.05 }), pose({
        spine: { x: -0.2 },
        head: { x: 0.12 },
        leftUpperLeg: { x: -0.24 },
        rightUpperLeg: { x: -0.18 },
        leftLowerLeg: { x: 0.32 },
        rightLowerLeg: { x: 0.22 },
        leftUpperArm: { x: -1.12, z: 0.72 },
        rightUpperArm: { x: -1.12, z: -0.72 }
      }), 'ease-in', ['spine', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm'], { effect: 'trail', bubble: '' }),
      frame(0.72, root({ y: 0.38, z: -0.24, rotX: 0.05, rotZ: 0.08 }), pose({
        spine: { x: 0.08 },
        head: { x: -0.06 },
        leftUpperLeg: { x: 0.08 },
        rightUpperLeg: { x: 0.16 },
        leftLowerLeg: { x: 0.18 },
        rightLowerLeg: { x: 0.28 },
        leftUpperArm: { x: -0.32, z: 0.36 },
        rightUpperArm: { x: -0.32, z: -0.36 }
      }), 'smooth', ['spine', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm']),
      frame(1.0, root({ y: -0.08, z: -0.32, scale: 0.96 }), pose({
        spine: { x: -0.08 },
        leftUpperLeg: { x: 0.44 },
        rightUpperLeg: { x: 0.44 },
        leftLowerLeg: { x: -0.12 },
        rightLowerLeg: { x: -0.12 },
        leftUpperArm: { x: 0.18, z: 0.28 },
        rightUpperArm: { x: 0.18, z: -0.28 }
      }), 'ease-out', ['spine', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm'], { effect: 'impact', bubble: '' }),
      frame(1.15, root({ z: -0.34 }), pose(), 'smooth', [])
    ]),
  'land-settle': () =>
    motion('template-land-settle', 'Template Land Settle', 0.72, false, [
      frame(0, root({ y: 0.16, scale: 1.03 }), pose({
        spine: { x: 0.08 },
        leftUpperArm: { x: -0.25, z: 0.25 },
        rightUpperArm: { x: -0.25, z: -0.25 },
        leftUpperLeg: { x: 0.18 },
        rightUpperLeg: { x: 0.18 }
      }), 'snap', ['spine', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg']),
      frame(0.16, root({ y: -0.16, scale: 0.92, rotX: -0.08 }), pose({
        spine: { x: -0.16 },
        head: { x: 0.12 },
        leftUpperLeg: { x: 0.72 },
        rightUpperLeg: { x: 0.72 },
        leftLowerLeg: { x: -0.2 },
        rightLowerLeg: { x: -0.2 },
        leftUpperArm: { x: 0.18, z: 0.36 },
        rightUpperArm: { x: 0.18, z: -0.36 }
      }), 'ease-out', ['spine', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftLowerLeg', 'rightLowerLeg', 'leftUpperArm', 'rightUpperArm'], { effect: 'impact', bubble: '' }),
      frame(0.42, root({ y: 0.04, scale: 1.03, rotX: 0.04 }), pose({
        spine: { x: 0.05 },
        head: { x: -0.04 },
        leftUpperLeg: { x: 0.12 },
        rightUpperLeg: { x: 0.12 },
        leftUpperArm: { x: -0.16, z: 0.18 },
        rightUpperArm: { x: -0.16, z: -0.18 }
      }), 'ease-in', ['spine', 'head', 'leftUpperLeg', 'rightUpperLeg', 'leftUpperArm', 'rightUpperArm']),
      frame(0.72, root(), pose(), 'smooth', [])
    ]),
  'turn-180': () =>
    motion('template-turn-180', 'Template Turn 180', 0.95, false, [
      frame(0, root({ rotY: 0, rotZ: -0.08 }), pose({
        spine: { y: -0.24, z: -0.08 },
        head: { y: -0.34 },
        leftUpperArm: { x: -0.25, z: 0.35 },
        rightUpperArm: { x: -0.1, z: -0.18 },
        leftUpperLeg: { x: 0.18 },
        rightUpperLeg: { x: -0.12 }
      }), 'ease-in', ['spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg']),
      frame(0.32, root({ rotY: 1.25, y: 0.08, rotZ: 0.16, scale: 1.03 }), pose({
        spine: { y: 0.32, z: 0.18 },
        head: { y: 0.44 },
        leftUpperArm: { x: -0.65, z: 0.5 },
        rightUpperArm: { x: -0.38, z: -0.44 },
        leftUpperLeg: { x: -0.12 },
        rightUpperLeg: { x: 0.32 }
      }), 'linear', ['spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg'], { effect: 'trail', bubble: '' }),
      frame(0.62, root({ rotY: 2.65, y: 0.03, rotZ: -0.12 }), pose({
        spine: { y: -0.18, z: -0.12 },
        head: { y: -0.28 },
        leftUpperArm: { x: -0.18, z: 0.2 },
        rightUpperArm: { x: -0.72, z: -0.52 },
        leftUpperLeg: { x: 0.26 },
        rightUpperLeg: { x: -0.08 }
      }), 'ease-out', ['spine', 'head', 'leftUpperArm', 'rightUpperArm', 'leftUpperLeg', 'rightUpperLeg']),
      frame(0.95, root({ rotY: Math.PI }), pose(), 'smooth', [])
    ])
};

function motion(id, name, duration, loop, frames) {
  return {
    version: 1,
    id,
    name,
    duration,
    loop,
    transition: { fadeIn: 0.08, fadeOut: loop ? 0.08 : 0.16 },
    frames
  };
}

function frame(time, rootPose, bonePose, interpolation = 'smooth', poseMask = null, event = null) {
  return {
    time,
    profile: 'relaxed',
    interpolation,
    event: event || { effect: 'none', bubble: '' },
    root: rootPose,
    pose: bonePose,
    poseMask: poseMask || undefined,
    tuning: LOCOMOTION_TUNING
  };
}

function root(patch = {}) {
  return { ...DEFAULT_ROOT_POSE, ...patch };
}

function pose(patch = {}) {
  return {
    ...clonePose(ZERO_POSE),
    ...Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, { ...ZERO_POSE[key], ...value }]))
  };
}

function clonePose(poseValue) {
  return Object.fromEntries(Object.entries(poseValue).map(([key, value]) => [key, { ...value }]));
}
