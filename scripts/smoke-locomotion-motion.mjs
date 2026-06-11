import assert from 'node:assert/strict';
import { LocomotionMotionController } from '../src/avatars/LocomotionMotionController.js';
import { validateNetworkMessage } from '../src/network/NetworkSchemas.js';

const controller = new LocomotionMotionController();

const firstStep = controller.update(1 / 60, { moving: true, grounded: true, speed: 0.55, forward: 1, strafe: 0.25, turn: 0 }, {}, {});
assert.equal(firstStep.active, true, 'walk should blend in on the first moving frames');
assert.equal(firstStep.template, 'walk');
assert.ok(firstStep.frame.poseMask.length > 0, 'walk frame should carry keyed humanoid pose slots');
assert.ok(firstStep.frame.runtimeLocomotion.blendWeight > 0, 'walk should expose a nonzero blend weight');
assert.ok(firstStep.frame.runtimeLocomotion.targetWeight > firstStep.frame.runtimeLocomotion.blendWeight, 'walk should ease toward its target');
assert.equal(firstStep.frame.runtimeLocomotion.forward, 1);
assert.equal(firstStep.frame.runtimeLocomotion.strafe, 0.25);

let runStep = firstStep;
for (let i = 0; i < 24; i += 1) {
  runStep = controller.update(1 / 60, { moving: true, grounded: true, speed: 1.2, forward: 0.45, strafe: 0.85, turn: 0.4 }, {}, {});
}
assert.equal(runStep.template, 'run', 'high sustained speed should promote walk to run');
assert.equal(runStep.active, true);
assert.ok(runStep.weight > firstStep.weight, 'run blend should build more weight than the first frame');
assert.equal(runStep.frame.runtimeLocomotion.strafe, 0.85);
assert.equal(runStep.frame.runtimeLocomotion.turn, 0.4);

const fadeStep = controller.update(1 / 60, { moving: false, grounded: true, speed: 0 }, {}, {});
assert.equal(fadeStep.active, true, 'stopping should fade out instead of snapping to idle');
assert.equal(fadeStep.frame.runtimeLocomotion.targetWeight, 0);
assert.ok(fadeStep.weight < runStep.weight, 'stopping should reduce locomotion weight');

let idleStep = fadeStep;
for (let i = 0; i < 45; i += 1) {
  idleStep = controller.update(1 / 60, { moving: false, grounded: true, speed: 0 }, {}, {});
}
assert.equal(idleStep.active, false, 'idle should fully fade the locomotion pose out');

const jumpStep = controller.update(1 / 60, { moving: false, grounded: false, speed: 0.2 }, {}, {});
assert.equal(jumpStep.template, 'jump');
assert.equal(jumpStep.active, true);

const landStep = controller.update(1 / 60, { moving: false, grounded: true, speed: 0 }, {}, {});
assert.equal(landStep.template, 'land');
assert.equal(landStep.active, true);

const blockedStep = controller.update(1 / 60, { moving: true, grounded: true, speed: 1 }, { active: 'wave' }, {});
assert.equal(blockedStep.active, false, 'active emotes should own the rig without runtime locomotion overlay');
assert.equal(blockedStep.template, 'blocked');

const cleanTransform = validateNetworkMessage({
  type: 'transform',
  from: 'peer-a',
  payload: {
    position: [1, 0, 2],
    rotationY: 0.2,
    grounded: true,
    moving: true,
    speed: 1.2,
    forward: 5,
    strafe: -0.5,
    turn: -2
  }
});
assert.equal(cleanTransform.payload.forward, 1, 'transform forward intent should be clamped');
assert.equal(cleanTransform.payload.strafe, -0.5);
assert.equal(cleanTransform.payload.turn, -1, 'transform turn intent should be clamped');

console.log('Locomotion motion smoke ok');
