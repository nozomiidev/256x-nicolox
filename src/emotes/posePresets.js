export const POSE_PRESETS = [
  {
    id: 'neutral',
    label: 'Neutral',
    root: { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 },
    pose: pose()
  },
  {
    id: 'wave-high',
    label: 'Wave High',
    root: { x: 0, y: 0.04, z: 0, rotX: 0, rotY: 0.2, rotZ: -0.08, scale: 1.02 },
    pose: pose({
      head: { x: -0.04, y: 0.22, z: 0.04 },
      spine: { x: 0, y: 0.06, z: -0.08 },
      leftUpperArm: { x: -0.15, y: 0.18, z: 0.12 },
      rightUpperArm: { x: -1.25, y: 0.28, z: -0.62 },
      rightLowerArm: { x: -0.38, y: 0.08, z: -0.34 },
      rightHand: { x: 0.08, y: 0.22, z: -0.18 }
    })
  },
  {
    id: 'jump-crouch',
    label: 'Jump Crouch',
    root: { x: 0, y: -0.12, z: 0, rotX: 0.04, rotY: 0, rotZ: 0, scale: 0.96 },
    pose: pose({
      head: { x: 0.08, y: 0, z: 0 },
      spine: { x: 0.18, y: 0, z: 0 },
      leftUpperArm: { x: 0.42, y: -0.1, z: 0.18 },
      rightUpperArm: { x: 0.42, y: 0.1, z: -0.18 },
      leftLowerArm: { x: -0.34, y: 0, z: 0.1 },
      rightLowerArm: { x: -0.34, y: 0, z: -0.1 },
      leftUpperLeg: { x: 0.55, y: 0.08, z: 0.06 },
      leftLowerLeg: { x: -0.48, y: 0, z: 0 },
      leftFoot: { x: 0.22, y: 0.06, z: 0.08 },
      rightUpperLeg: { x: 0.55, y: -0.08, z: -0.06 },
      rightLowerLeg: { x: -0.48, y: 0, z: 0 },
      rightFoot: { x: 0.22, y: -0.06, z: -0.08 }
    })
  },
  {
    id: 'point-forward',
    label: 'Point',
    root: { x: 0, y: 0, z: -0.12, rotX: -0.08, rotY: 0.18, rotZ: 0, scale: 1.02 },
    pose: pose({
      head: { x: -0.03, y: 0.38, z: 0.02 },
      spine: { x: 0, y: 0.12, z: 0.04 },
      leftUpperArm: { x: -0.18, y: -0.22, z: 0.2 },
      rightUpperArm: { x: -1.05, y: 0.62, z: -0.36 },
      rightLowerArm: { x: -0.06, y: 0.25, z: -0.08 },
      rightHand: { x: 0, y: 0.18, z: -0.02 },
      rightUpperLeg: { x: -0.08, y: 0, z: -0.04 }
    })
  },
  {
    id: 'dance-left',
    label: 'Dance L',
    root: { x: -0.12, y: 0.18, z: 0, rotX: 0, rotY: 0.65, rotZ: 0.16, scale: 1.04 },
    pose: pose({
      head: { x: 0.04, y: 0.22, z: -0.12 },
      spine: { x: 0.02, y: 0.18, z: 0.28 },
      leftUpperArm: { x: -1, y: -0.18, z: 0.48 },
      rightUpperArm: { x: -0.25, y: 0.24, z: -0.38 },
      leftLowerArm: { x: -0.18, y: 0.08, z: 0.26 },
      rightLowerArm: { x: 0.12, y: -0.1, z: -0.18 },
      leftUpperLeg: { x: 0.22, y: 0.12, z: 0.1 },
      leftFoot: { x: 0.08, y: 0.12, z: 0.04 },
      rightUpperLeg: { x: -0.16, y: -0.08, z: -0.04 },
      rightFoot: { x: -0.06, y: -0.08, z: -0.04 }
    })
  },
  {
    id: 'dance-right',
    label: 'Dance R',
    root: { x: 0.12, y: 0.18, z: 0, rotX: 0, rotY: -0.65, rotZ: -0.16, scale: 1.04 },
    pose: pose({
      head: { x: 0.04, y: -0.22, z: 0.12 },
      spine: { x: 0.02, y: -0.18, z: -0.28 },
      leftUpperArm: { x: -0.25, y: -0.24, z: 0.38 },
      rightUpperArm: { x: -1, y: 0.18, z: -0.48 },
      leftLowerArm: { x: 0.12, y: 0.1, z: 0.18 },
      rightLowerArm: { x: -0.18, y: -0.08, z: -0.26 },
      leftUpperLeg: { x: -0.16, y: 0.08, z: 0.04 },
      leftFoot: { x: -0.06, y: 0.08, z: 0.04 },
      rightUpperLeg: { x: 0.22, y: -0.12, z: -0.1 },
      rightFoot: { x: 0.08, y: -0.12, z: -0.04 }
    })
  },
  {
    id: 'sit-low',
    label: 'Sit Low',
    root: { x: 0, y: -0.42, z: 0, rotX: -0.16, rotY: 0, rotZ: 0, scale: 0.98 },
    pose: pose({
      head: { x: -0.08, y: 0, z: 0 },
      spine: { x: -0.16, y: 0, z: 0 },
      leftUpperArm: { x: -0.34, y: 0.18, z: 0.1 },
      rightUpperArm: { x: -0.34, y: -0.18, z: -0.1 },
      leftLowerArm: { x: -0.18, y: 0.08, z: 0.04 },
      rightLowerArm: { x: -0.18, y: -0.08, z: -0.04 },
      leftUpperLeg: { x: -1.2, y: 0.04, z: 0.08 },
      leftLowerLeg: { x: 1.1, y: 0, z: 0 },
      leftFoot: { x: 0.25, y: 0.04, z: 0.03 },
      rightUpperLeg: { x: -1.2, y: -0.04, z: -0.08 },
      rightLowerLeg: { x: 1.1, y: 0, z: 0 },
      rightFoot: { x: 0.25, y: -0.04, z: -0.03 }
    })
  }
];

function pose(patch = {}) {
  return {
    hips: { x: 0, y: 0, z: 0, ...patch.hips },
    spine: { x: 0, y: 0, z: 0, ...patch.spine },
    head: { x: 0, y: 0, z: 0, ...patch.head },
    leftUpperArm: { x: 0, y: 0, z: 0, ...patch.leftUpperArm },
    leftLowerArm: { x: 0, y: 0, z: 0, ...patch.leftLowerArm },
    leftHand: { x: 0, y: 0, z: 0, ...patch.leftHand },
    rightUpperArm: { x: 0, y: 0, z: 0, ...patch.rightUpperArm },
    rightLowerArm: { x: 0, y: 0, z: 0, ...patch.rightLowerArm },
    rightHand: { x: 0, y: 0, z: 0, ...patch.rightHand },
    leftUpperLeg: { x: 0, y: 0, z: 0, ...patch.leftUpperLeg },
    leftLowerLeg: { x: 0, y: 0, z: 0, ...patch.leftLowerLeg },
    leftFoot: { x: 0, y: 0, z: 0, ...patch.leftFoot },
    rightUpperLeg: { x: 0, y: 0, z: 0, ...patch.rightUpperLeg },
    rightLowerLeg: { x: 0, y: 0, z: 0, ...patch.rightLowerLeg },
    rightFoot: { x: 0, y: 0, z: 0, ...patch.rightFoot }
  };
}
