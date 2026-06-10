import { DEFAULT_ROOT_POSE, MOTION_POSE_KEYS, normalizeMotion } from './MotionStudio.js';

const ZERO_POSE = Object.fromEntries(MOTION_POSE_KEYS.map((key) => [key, { x: 0, y: 0, z: 0 }]));

const BASE_TUNING = {
  armDrop: 0.35,
  armX: 0.08,
  armY: 0.5,
  armZ: 0.18,
  walkSwing: 0.55,
  walkStride: 0.8,
  kneeLift: 0.75,
  footRoll: 0.7,
  hipBounce: 0.8,
  bodyLean: 0.75,
  idle: 0.8
};

export const BUILTIN_MOTION_IDS = ['wave', 'clap', 'jump', 'sit', 'dance', 'point'];

export function builtInMotionForEmote(id) {
  const factory = MOTIONS[id];
  return factory ? normalizeMotion(factory()) : null;
}

export function builtInMotionCatalog() {
  return BUILTIN_MOTION_IDS.map((id) => builtInMotionForEmote(id)).filter(Boolean);
}

const MOTIONS = {
  wave: () =>
    motion('builtin-wave', 'Built-in Wave', 1.45, [
      frame(0, root(), pose({ rightUpperArm: { x: -0.95, y: -0.35, z: -0.55 }, head: { y: 0.16 } }), 'ease-out'),
      frame(0.35, root({ y: 0.04, rotZ: -0.08 }), pose({ rightUpperArm: { x: -1.22, y: -0.15, z: -0.82 }, head: { y: 0.24 } }), 'linear'),
      frame(0.72, root({ y: 0.02, rotZ: 0.08 }), pose({ rightUpperArm: { x: -0.92, y: -0.55, z: -0.22 }, head: { y: 0.12 } }), 'linear'),
      frame(1.1, root({ y: 0.03, rotZ: -0.08 }), pose({ rightUpperArm: { x: -1.18, y: -0.12, z: -0.86 }, head: { y: 0.24 } }), 'ease-in'),
      frame(1.45, root(), pose())
    ]),
  clap: () =>
    motion('builtin-clap', 'Built-in Clap', 1.2, [
      frame(0, root({ scale: 0.98 }), pose({ leftUpperArm: { x: -0.35, y: 0.35, z: 0.35 }, rightUpperArm: { x: -0.35, y: -0.35, z: -0.35 } }), 'snap'),
      frame(0.25, root({ y: 0.04, scale: 1.04 }), pose({ leftUpperArm: { x: -0.92, y: -0.18, z: 0.82 }, rightUpperArm: { x: -0.92, y: 0.18, z: -0.82 }, spine: { z: 0.04 } }), 'snap'),
      frame(0.5, root({ scale: 0.98 }), pose({ leftUpperArm: { x: -0.42, y: 0.38, z: 0.42 }, rightUpperArm: { x: -0.42, y: -0.38, z: -0.42 } }), 'snap'),
      frame(0.75, root({ y: 0.04, scale: 1.04 }), pose({ leftUpperArm: { x: -0.92, y: -0.18, z: 0.82 }, rightUpperArm: { x: -0.92, y: 0.18, z: -0.82 }, spine: { z: -0.04 } }), 'ease-in'),
      frame(1.2, root(), pose())
    ]),
  jump: () =>
    motion('builtin-jump', 'Built-in Jump', 0.95, [
      frame(0, root({ y: -0.08, scale: 0.96 }), pose({ leftUpperLeg: { x: 0.38 }, rightUpperLeg: { x: 0.38 }, leftUpperArm: { x: 0.35, z: 0.38 }, rightUpperArm: { x: 0.35, z: -0.38 } }), 'ease-out'),
      frame(0.38, root({ y: 0.62, scale: 1.05, rotZ: 0.06 }), pose({ leftUpperLeg: { x: -0.18 }, rightUpperLeg: { x: -0.18 }, leftUpperArm: { x: -1.1, z: 0.65 }, rightUpperArm: { x: -1.1, z: -0.65 }, spine: { x: -0.14 } }), 'ease-in'),
      frame(0.68, root({ y: 0.16, scale: 1.01, rotZ: -0.04 }), pose({ leftUpperLeg: { x: 0.12 }, rightUpperLeg: { x: 0.12 }, leftUpperArm: { x: -0.28, z: 0.3 }, rightUpperArm: { x: -0.28, z: -0.3 } }), 'smooth'),
      frame(0.95, root(), pose())
    ]),
  sit: () =>
    motion('builtin-sit', 'Built-in Sit', 1.8, [
      frame(0, root(), pose()),
      frame(0.6, root({ y: -0.28, rotX: -0.1 }), pose({ spine: { x: -0.08 }, leftUpperLeg: { x: -0.85 }, rightUpperLeg: { x: -0.85 }, leftUpperArm: { x: -0.2, z: 0.2 }, rightUpperArm: { x: -0.2, z: -0.2 } })),
      frame(1.35, root({ y: -0.42, rotX: -0.16, scale: 0.98 }), pose({ spine: { x: -0.12 }, head: { x: 0.12 }, leftUpperLeg: { x: -1.2 }, rightUpperLeg: { x: -1.2 }, leftUpperArm: { x: -0.34, z: 0.24 }, rightUpperArm: { x: -0.34, z: -0.24 } })),
      frame(1.8, root(), pose())
    ]),
  dance: () =>
    motion('builtin-dance', 'Built-in Dance', 2.35, [
      frame(0, root({ y: 0.03, rotY: 0 }), pose({ leftUpperArm: { x: -0.35, z: 0.6 }, rightUpperArm: { x: -0.85, z: -0.35 }, spine: { z: 0.18 } })),
      frame(0.45, root({ y: 0.18, rotY: 0.65, rotZ: 0.16, scale: 1.04 }), pose({ leftUpperArm: { x: -1.0, z: 0.35 }, rightUpperArm: { x: -0.25, z: -0.8 }, leftUpperLeg: { x: 0.22 }, rightUpperLeg: { x: -0.16 }, head: { y: 0.22 } })),
      frame(0.95, root({ y: 0.04, rotY: 1.55, rotZ: -0.14 }), pose({ leftUpperArm: { x: -0.22, z: 0.8 }, rightUpperArm: { x: -1.05, z: -0.35 }, leftUpperLeg: { x: -0.18 }, rightUpperLeg: { x: 0.24 }, spine: { z: -0.2 } })),
      frame(1.45, root({ y: 0.18, rotY: 2.35, rotZ: 0.12, scale: 1.04 }), pose({ leftUpperArm: { x: -1.0, z: 0.45 }, rightUpperArm: { x: -0.3, z: -0.85 }, leftUpperLeg: { x: 0.24 }, rightUpperLeg: { x: -0.18 }, head: { y: -0.2 } })),
      frame(2.35, root({ rotY: Math.PI * 2 }), pose())
    ]),
  point: () =>
    motion('builtin-point', 'Built-in Point', 1.25, [
      frame(0, root(), pose()),
      frame(0.32, root({ z: -0.08, rotX: -0.06 }), pose({ rightUpperArm: { x: -0.78, y: 0.62, z: -0.42 }, leftUpperArm: { x: -0.18, z: 0.22 }, head: { y: 0.3 }, spine: { y: 0.12 } })),
      frame(0.9, root({ z: -0.14, rotX: -0.08, scale: 1.02 }), pose({ rightUpperArm: { x: -0.95, y: 0.72, z: -0.5 }, rightUpperLeg: { x: -0.08 }, head: { y: 0.38 }, spine: { y: 0.18 } })),
      frame(1.25, root(), pose())
    ])
};

function motion(id, name, duration, frames) {
  return {
    version: 1,
    id,
    name,
    duration,
    loop: false,
    frames
  };
}

function frame(time, rootPose, bonePose, interpolation = 'smooth') {
  return {
    time,
    profile: 'relaxed',
    interpolation,
    root: rootPose,
    pose: bonePose,
    tuning: BASE_TUNING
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
