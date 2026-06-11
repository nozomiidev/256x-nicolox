import { MOTION_POSE_KEYS, normalizeMotion, resampleMotionToFrameGrid } from './MotionStudio.js';

export const MOTION_POLISH_PRESETS = [
  {
    id: 'subtle-arcs',
    label: 'Subtle arcs',
    suffix: 'polished',
    frameRate: 8,
    maxFrames: 10,
    strength: 0.55,
    bounce: 0.055,
    sway: 0.11,
    twist: 0.09,
    armFollow: 0.12,
    legFollow: 0.06
  },
  {
    id: 'action-punch',
    label: 'Action punch',
    suffix: 'action polish',
    frameRate: 10,
    maxFrames: 12,
    strength: 0.9,
    bounce: 0.095,
    sway: 0.18,
    twist: 0.16,
    armFollow: 0.22,
    legFollow: 0.11
  },
  {
    id: 'held-object',
    label: 'Held object',
    suffix: 'held polish',
    frameRate: 8,
    maxFrames: 9,
    strength: 0.75,
    bounce: 0.045,
    sway: 0.14,
    twist: 0.12,
    armFollow: 0.26,
    legFollow: 0.04
  }
];

export function getMotionPolishPreset(id) {
  return MOTION_POLISH_PRESETS.find((preset) => preset.id === id) || MOTION_POLISH_PRESETS[0];
}

export function polishMotion(motion = {}, presetId = 'subtle-arcs') {
  const preset = getMotionPolishPreset(presetId);
  const source = normalizeMotion(motion);
  const dense = resampleMotionToFrameGrid(source, preset.frameRate, preset.maxFrames);
  const frames = dense.frames.map((frame, index) => polishFrame(frame, dense, preset, index));
  return normalizeMotion({
    ...dense,
    id: `${dense.id}-${preset.id}`,
    name: polishedName(dense.name, preset),
    transition: {
      fadeIn: Math.max(0.08, dense.transition?.fadeIn ?? 0.12),
      fadeOut: Math.max(0.16, dense.transition?.fadeOut ?? 0.18)
    },
    frames
  });
}

function polishFrame(frame, motion, preset, index) {
  const duration = Math.max(0.001, Number(motion.duration) || 1);
  const phase = Math.max(0, Math.min(1, (Number(frame.time) || 0) / duration));
  const envelope = Math.sin(Math.PI * phase);
  const beat = Math.sin(Math.PI * 2 * phase);
  const secondary = Math.sin(Math.PI * 4 * phase + 0.45);
  const lead = index % 2 === 0 ? 1 : -1;
  const strength = preset.strength;
  const bounce = Math.abs(secondary) * preset.bounce * envelope;
  const sway = beat * preset.sway * envelope;
  const twist = Math.sin(Math.PI * 2 * phase + 0.85) * preset.twist * envelope;
  const pose = clonePose(frame.pose);
  addRotation(pose, 'hips', { x: -bounce * 0.55, y: twist * 0.35, z: sway * 0.45 }, strength);
  addRotation(pose, 'spine', { x: -bounce * 0.75, y: twist, z: -sway * 0.85 }, strength);
  addRotation(pose, 'head', { x: bounce * 0.45, y: -twist * 0.38, z: sway * 0.28 }, strength);
  addRotation(pose, 'leftUpperArm', { x: -bounce * 1.6, y: -twist * 0.34, z: sway * 0.42 + lead * preset.armFollow * 0.16 }, strength);
  addRotation(pose, 'rightUpperArm', { x: -bounce * 1.6, y: twist * 0.34, z: -sway * 0.42 - lead * preset.armFollow * 0.16 }, strength);
  addRotation(pose, 'leftLowerArm', { x: -preset.armFollow * envelope * 0.18, y: sway * 0.12, z: -twist * 0.16 }, strength);
  addRotation(pose, 'rightLowerArm', { x: -preset.armFollow * envelope * 0.18, y: -sway * 0.12, z: twist * 0.16 }, strength);
  addRotation(pose, 'leftUpperLeg', { x: -preset.legFollow * envelope * lead, z: sway * 0.18 }, strength);
  addRotation(pose, 'rightUpperLeg', { x: preset.legFollow * envelope * lead, z: -sway * 0.18 }, strength);
  const poseMask = mergeMasks(frame.poseMask, activePoseKeys(pose), [
    'hips',
    'spine',
    'head',
    'leftUpperArm',
    'leftLowerArm',
    'rightUpperArm',
    'rightLowerArm',
    'leftUpperLeg',
    'rightUpperLeg'
  ]);
  return {
    ...frame,
    interpolation: frame.interpolation === 'linear' ? 'smooth' : frame.interpolation,
    root: {
      ...frame.root,
      y: (Number(frame.root?.y) || 0) + bounce,
      rotY: (Number(frame.root?.rotY) || 0) + twist * 0.22 * strength,
      rotZ: (Number(frame.root?.rotZ) || 0) + sway * 0.35 * strength,
      scale: (Number(frame.root?.scale) || 1) + envelope * 0.012 * strength
    },
    pose,
    poseMask,
    tuning: {
      ...frame.tuning,
      walkSwing: Math.max(Number(frame.tuning?.walkSwing) || 0, 0.45 + strength * 0.2),
      hipBounce: Math.max(Number(frame.tuning?.hipBounce) || 0, 0.65 + strength * 0.25),
      bodyLean: Math.max(Number(frame.tuning?.bodyLean) || 0, 0.55 + strength * 0.2),
      idle: Math.max(Number(frame.tuning?.idle) || 0, 0.55 + strength * 0.2)
    }
  };
}

function addRotation(pose, key, patch, strength) {
  if (!pose[key]) pose[key] = { x: 0, y: 0, z: 0 };
  for (const axis of ['x', 'y', 'z']) {
    pose[key][axis] = (Number(pose[key][axis]) || 0) + (Number(patch[axis]) || 0) * strength;
  }
}

function clonePose(pose = {}) {
  return Object.fromEntries(
    MOTION_POSE_KEYS.map((key) => [
      key,
      {
        x: Number(pose?.[key]?.x) || 0,
        y: Number(pose?.[key]?.y) || 0,
        z: Number(pose?.[key]?.z) || 0
      }
    ])
  );
}

function activePoseKeys(pose = {}) {
  return MOTION_POSE_KEYS.filter((key) => {
    const rotation = pose?.[key] || {};
    return ['x', 'y', 'z'].some((axis) => Math.abs(Number(rotation[axis]) || 0) > 0.001);
  });
}

function mergeMasks(...masks) {
  return [
    ...new Set(
      masks
        .flat()
        .map(String)
        .filter((key) => MOTION_POSE_KEYS.includes(key))
    )
  ];
}

function polishedName(name, preset) {
  const base = String(name || 'Motion').replace(/\s+(polished|action polish|held polish)$/i, '');
  return `${base} ${preset.suffix}`.slice(0, 48);
}
