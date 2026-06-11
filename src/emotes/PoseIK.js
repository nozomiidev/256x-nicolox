const LIMB_CONFIG = {
  rightArm: {
    label: 'R Arm',
    upper: 'rightUpperArm',
    lower: 'rightLowerArm',
    end: 'rightHand',
    sideSign: 1,
    kind: 'arm'
  },
  leftArm: {
    label: 'L Arm',
    upper: 'leftUpperArm',
    lower: 'leftLowerArm',
    end: 'leftHand',
    sideSign: -1,
    kind: 'arm'
  },
  rightLeg: {
    label: 'R Leg',
    upper: 'rightUpperLeg',
    lower: 'rightLowerLeg',
    end: 'rightFoot',
    sideSign: -1,
    kind: 'leg'
  },
  leftLeg: {
    label: 'L Leg',
    upper: 'leftUpperLeg',
    lower: 'leftLowerLeg',
    end: 'leftFoot',
    sideSign: 1,
    kind: 'leg'
  }
};

export const IK_LIMBS = Object.entries(LIMB_CONFIG).map(([id, config]) => ({
  id,
  label: config.label,
  kind: config.kind
}));

export const IK_POSE_PRESETS = [
  { id: 'right-reach', label: 'R Reach', limb: 'rightArm', reach: 0.95, height: 0.35, side: 0.38, bend: 0.22 },
  { id: 'left-hold', label: 'L Hold', limb: 'leftArm', reach: 0.58, height: -0.18, side: -0.24, bend: 0.62 },
  { id: 'right-point', label: 'R Point', limb: 'rightArm', reach: 1, height: 0.08, side: 0.62, bend: 0.05 },
  { id: 'left-plant', label: 'L Plant', limb: 'leftLeg', reach: 0.52, height: -0.42, side: 0.2, bend: 0.78 },
  { id: 'right-kick', label: 'R Kick', limb: 'rightLeg', reach: 0.92, height: 0.22, side: -0.12, bend: -0.15 }
];

export function solveIKPose({ pose = {}, limb = 'rightArm', reach = 0.75, height = 0, side = 0, bend = 0.35 } = {}) {
  const config = LIMB_CONFIG[limb] || LIMB_CONFIG.rightArm;
  const next = clonePose(pose);
  const values =
    config.kind === 'leg'
      ? solveLeg(config, { reach, height, side, bend })
      : solveArm(config, { reach, height, side, bend });
  next[config.upper] = values.upper;
  next[config.lower] = values.lower;
  next[config.end] = values.end;
  return {
    pose: next,
    poseMask: [config.upper, config.lower, config.end],
    label: config.label
  };
}

export function normalizeIKValue(value, fallback = 0, min = -1, max = 1) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return clamp(number, min, max);
}

function solveArm(config, target) {
  const reach = normalizeIKValue(target.reach, 0.75, 0, 1);
  const height = normalizeIKValue(target.height, 0);
  const side = normalizeIKValue(target.side, 0);
  const bend = normalizeIKValue(target.bend, 0.35);
  const s = config.sideSign;
  const high = Math.max(0, height);
  const low = Math.max(0, -height);
  return {
    upper: {
      x: clamp(-0.22 - reach * 0.78 - high * 0.48 + low * 0.14, -1.75, 1.2),
      y: clamp(s * (reach * 0.18 + side * 0.62), -1.4, 1.4),
      z: clamp(-s * (0.18 + high * 0.5 + side * 0.18 - low * 0.12), -1.4, 1.4)
    },
    lower: {
      x: clamp(-0.08 - Math.max(0, bend) * 0.68 + Math.max(0, -bend) * 0.24 + reach * 0.08, -1.75, 1.75),
      y: clamp(s * side * 0.16, -0.55, 0.55),
      z: clamp(-s * (0.04 + bend * 0.42 + high * 0.08), -1.25, 1.25)
    },
    end: {
      x: clamp(height * 0.08, -0.5, 0.5),
      y: clamp(s * (side * 0.2 + reach * 0.08), -0.55, 0.55),
      z: clamp(-s * bend * 0.14, -0.55, 0.55)
    }
  };
}

function solveLeg(config, target) {
  const reach = normalizeIKValue(target.reach, 0.45, 0, 1);
  const height = normalizeIKValue(target.height, -0.2);
  const side = normalizeIKValue(target.side, 0);
  const bend = normalizeIKValue(target.bend, 0.45);
  const s = config.sideSign;
  const lift = Math.max(0, height);
  const plant = Math.max(0, -height);
  return {
    upper: {
      x: clamp(-plant * 0.65 + lift * 0.62 + reach * 0.42, -1.5, 1.5),
      y: clamp(s * side * 0.2, -0.65, 0.65),
      z: clamp(s * (side * 0.16 + plant * 0.08), -0.65, 0.65)
    },
    lower: {
      x: clamp(plant * 1.25 - bend * 0.62 - lift * 0.28, -1.75, 1.75),
      y: clamp(s * side * 0.08, -0.45, 0.45),
      z: clamp(s * side * 0.08, -0.45, 0.45)
    },
    end: {
      x: clamp(plant * 0.22 + bend * 0.2 - reach * 0.16, -0.65, 0.65),
      y: clamp(s * side * 0.14, -0.45, 0.45),
      z: clamp(s * (side * 0.1 - lift * 0.06), -0.45, 0.45)
    }
  };
}

function clonePose(pose = {}) {
  const keys = [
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
  return Object.fromEntries(
    keys.map((key) => [
      key,
      {
        x: Number(pose?.[key]?.x) || 0,
        y: Number(pose?.[key]?.y) || 0,
        z: Number(pose?.[key]?.z) || 0
      }
    ])
  );
}

function clamp(value, min, max) {
  const number = Number(value) || 0;
  return Math.max(min, Math.min(max, number));
}
