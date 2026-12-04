import test from 'node:test';
import assert from 'node:assert/strict';
import { createRooms } from '../rooms.mjs';
import { SPAWN } from '../public/meet.js';
import { frame } from '../public/road.js';

test('20-player rooms: capacity, Quick Join, shared traffic, validation, leave and expiry', () => {
  let now = 100;
  const rooms = createRooms(() => now), users = [];
  for (let i = 0; i < 20; i++) { const u = rooms.join('dallas-1', 'Driver ' + i); assert(u.token); users.push(u); }
  assert.equal(users[0].x, SPAWN.x); assert.equal(users[0].heading, SPAWN.heading);
  assert.equal(rooms.join('dallas-1', 'Overflow').status, 409);
  assert.equal(rooms.join('', 'Quick').room, 'dallas-2');
  assert.equal(rooms.list()[0].players, 20);
  const p = frame.toWorld(20000, 9), local = { x: p.x, z: p.z, s: 20000, d: 9, vs: 30, speed: 30, heading: 0, steer: 0, score: 0 };
  rooms.state(users[0].token, local); rooms.state(users[1].token, local);
  for (let i = 0; i < 20; i++) rooms.step(.05);
  const a = rooms.state(users[0].token, local), b = rooms.state(users[1].token, local);
  assert.equal(a.players.length, 19);
  assert.deepEqual(a.traffic, b.traffic);
  assert(a.traffic.length > 40, `${a.traffic.length} shared cars`);
  assert.equal(rooms.state('invalid', local).status, 401);
  assert.equal(rooms.state(users[0].token, { ...local, x: NaN }).status, 400);
  rooms.leave(users[0].token);
  assert.equal(rooms.list()[0].players, 19);
  now += 11000;
  assert(rooms.list().every(r => r.players === 0));
  assert.equal(rooms.state(users[1].token, local).status, 401);
});

test('each player keeps its own traffic window', () => {
  let now = 0;
  const rooms = createRooms(() => now);
  const a = rooms.join('dallas-3', 'A'), b = rooms.join('dallas-3', 'B');
  const at = s => { const p = frame.toWorld(s, 9); return { x: p.x, z: p.z, s, d: 9, vs: 30, heading: 0 }; };
  rooms.state(a.token, at(10000)); rooms.state(b.token, at(90000));
  for (let i = 0; i < 10; i++) rooms.step(.1);
  assert(rooms.state(a.token, at(10000)).traffic.length > 20);
  assert(rooms.state(b.token, at(90000)).traffic.length > 20);
});
