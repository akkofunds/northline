import test from 'node:test';
import assert from 'node:assert/strict';
import { smoothRemote } from '../public/remote-pose.js';

test('remote cars follow the shortest arc and teleport on recovery', () => {
  const pose = { x: 2, z: 100, heading: Math.PI - .01, steer: 0 };
  smoothRemote(pose, { x: 2, z: 101, heading: -Math.PI + .01, steer: .2 }, 1 / 60);
  assert(pose.heading > Math.PI - .01 && pose.heading < Math.PI + .01);
  assert.equal(pose.x, 2); assert(pose.z > 100 && pose.z < 101); assert(pose.steer > 0);
  smoothRemote(pose, { x: -2, z: 500, heading: 0, steer: 0 }, 1 / 60);
  assert.equal(pose.z, 500); assert.equal(pose.x, -2); assert.equal(pose.heading, 0);
});
