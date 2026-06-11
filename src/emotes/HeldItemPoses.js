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
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm']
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
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm']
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
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm', 'leftHand']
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
    poseMask: ['head', 'spine', 'leftUpperArm', 'leftLowerArm']
  }
];

export function getHeldItemPosePreset(heldItemId) {
  return HELD_ITEM_POSE_PRESETS.find((preset) => preset.heldItemId === heldItemId || preset.id === heldItemId) || null;
}
