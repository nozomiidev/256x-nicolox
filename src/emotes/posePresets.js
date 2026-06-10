export const POSE_PRESETS = [
  {
    id: 'neutral',
    label: 'Neutral',
    root: { x: 0, y: 0, z: 0, rotX: 0, rotY: 0, rotZ: 0, scale: 1 },
    controls: { headY: 0, spineZ: 0, leftArmX: 0, rightArmX: 0, leftLegX: 0, rightLegX: 0 }
  },
  {
    id: 'wave-high',
    label: 'Wave High',
    root: { x: 0, y: 0.04, z: 0, rotX: 0, rotY: 0.2, rotZ: -0.08, scale: 1.02 },
    controls: { headY: 0.22, spineZ: -0.08, leftArmX: -0.15, rightArmX: -1.25, leftLegX: 0, rightLegX: 0 }
  },
  {
    id: 'jump-crouch',
    label: 'Jump Crouch',
    root: { x: 0, y: -0.12, z: 0, rotX: 0.04, rotY: 0, rotZ: 0, scale: 0.96 },
    controls: { headY: 0, spineZ: 0, leftArmX: 0.42, rightArmX: 0.42, leftLegX: 0.55, rightLegX: 0.55 }
  },
  {
    id: 'point-forward',
    label: 'Point',
    root: { x: 0, y: 0, z: -0.12, rotX: -0.08, rotY: 0.18, rotZ: 0, scale: 1.02 },
    controls: { headY: 0.38, spineZ: 0.04, leftArmX: -0.18, rightArmX: -1.05, leftLegX: 0, rightLegX: -0.08 }
  },
  {
    id: 'dance-left',
    label: 'Dance L',
    root: { x: -0.12, y: 0.18, z: 0, rotX: 0, rotY: 0.65, rotZ: 0.16, scale: 1.04 },
    controls: { headY: 0.22, spineZ: 0.28, leftArmX: -1, rightArmX: -0.25, leftLegX: 0.22, rightLegX: -0.16 }
  },
  {
    id: 'dance-right',
    label: 'Dance R',
    root: { x: 0.12, y: 0.18, z: 0, rotX: 0, rotY: -0.65, rotZ: -0.16, scale: 1.04 },
    controls: { headY: -0.22, spineZ: -0.28, leftArmX: -0.25, rightArmX: -1, leftLegX: -0.16, rightLegX: 0.22 }
  },
  {
    id: 'sit-low',
    label: 'Sit Low',
    root: { x: 0, y: -0.42, z: 0, rotX: -0.16, rotY: 0, rotZ: 0, scale: 0.98 },
    controls: { headY: 0, spineZ: 0, leftArmX: -0.34, rightArmX: -0.34, leftLegX: -1.2, rightLegX: -1.2 }
  }
];
