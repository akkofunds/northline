import test from 'node:test';
import assert from 'node:assert/strict';
import { frame, LOOP_LENGTH, XS, laneD, exits, nextExit, MEET, MILE, roadAt, placeAt, places, speedLimitAt, surfaceAt, SURFACE, wrap, loopDelta, crossings } from '../public/road.js';
import { signPlan } from '../public/sign-plan.js';
import { parseShield } from '../public/signs.js';

test('the loop follows the real PGBT / SH 161 / I-20 / I-635 ring at 1:1 scale', () => {
  assert(LOOP_LENGTH > 140000 && LOOP_LENGTH < 160000, `${(LOOP_LENGTH / 1000).toFixed(1)} km`);
  const refs = new Set(); for (let s = 0; s < LOOP_LENGTH; s += 500) refs.add(roadAt(s).ref);
  for (const r of ['PGBT', 'I-20', 'I-635']) assert(refs.has(r), `passes ${r}`);
  const names = places.map(p => p.name);
  for (const n of ['Sachse', 'Garland', 'Carrollton', 'Irving', 'Grand Prairie', 'Mesquite']) assert(names.some(x => x.startsWith(n)), `passes ${n}`);
  assert.equal(placeAt(10), 'Sachse');
  // The centreline closes on itself.
  const a = frame.at(0), b = frame.at(LOOP_LENGTH - .01);
  assert(Math.hypot(a.x - b.x, a.z - b.z) < 1);
});

test('projection round-trips road coordinates', () => {
  for (let s = 1234; s < LOOP_LENGTH; s += 9871) for (const d of [-30, -5, 0, 7.4, 40]) {
    const p = frame.toWorld(s, d), q = frame.project(p.x, p.z, s + 20);
    assert(Math.abs(loopDelta(q.s, s)) < .5 && Math.abs(q.d - d) < .1, `s=${s} d=${d} -> ${q.s.toFixed(2)},${q.d.toFixed(2)}`);
  }
});

test('eight freeway lanes: four each way, with frontage roads outside', () => {
  const ds = [0, 1, 2, 3].map(l => laneD(0, l));
  assert.deepEqual(ds.map(d => d > 0), [true, true, true, true]);
  assert.deepEqual([0, 1, 2, 3].map(l => laneD(1, l) < 0), [true, true, true, true]);
  for (let l = 1; l < 4; l++) assert(Math.abs(ds[l] - ds[l - 1] - XS.lane) < 1e-9);
  assert(XS.mainEdge - XS.inner >= 4 * 3.6);
  const s = 30000;
  assert.equal(surfaceAt(s, laneD(0, 2)), SURFACE.ROAD);
  assert.equal(surfaceAt(s, laneD(1, 2)), SURFACE.ROAD);
  assert.equal(surfaceAt(s, 0), SURFACE.WALL, 'concrete median barrier');
  assert.equal(surfaceAt(s, laneD(0, 4)), SURFACE.FRONTAGE);
});

test('the Sachse Meet exit comes up as you complete a westbound lap', () => {
  const meet = exits.find(e => e.meet);
  assert(meet && meet.dir === 0);
  const ahead = nextExit(0, MEET.exitGore - 1000);
  assert.equal(ahead.exit, meet);
  assert(Math.abs(ahead.distance - 1000) < 1);
  // Exits are announced at least every few miles all the way round.
  for (const dir of [0, 1]) for (let s = 0; s < LOOP_LENGTH; s += 2000) assert(nextExit(dir, s).distance < 9 * MILE);
  assert(speedLimitAt(5000) >= 60);
});

test('green advance signs show the true distance to their exit', () => {
  const plan = signPlan();
  let checked = 0;
  for (const p of plan.list) {
    if (!p.exit) continue;
    const spec = p.panels[0].spec, m = /^(1\/2|\d+) MILES?$/.exec(spec.bottom || '');
    if (!m) continue;
    const miles = m[1] === '1/2' ? .5 : +m[1];
    const gap = p.dir ? loopDelta(p.s, p.exit.s) : loopDelta(p.exit.s, p.s);
    assert(Math.abs(gap - miles * MILE) < 130, `${spec.bottom} sign for ${spec.streets} is ${(gap / MILE).toFixed(2)} mi away`);
    checked++;
  }
  assert(checked > 150, `${checked} advance signs checked`);
  const meetSigns = plan.list.filter(p => p.exit && p.exit.meet).map(p => p.panels[0].spec.bottom);
  for (const b of ['1 MILE', '1/2 MILE', 'EXIT ONLY']) assert(meetSigns.includes(b), `meet exit has a ${b} sign`);
});

test('sign planner keeps signs apart and off ramps', () => {
  const plan = signPlan();
  for (const [, list] of plan.buckets) assert(list.length <= 8);
  const gantries = plan.list.filter(p => p.type === 'gantry');
  for (const dir of [0, 1]) {
    const us = gantries.filter(g => g.dir === dir).map(g => g.s).sort((a, b) => a - b);
    for (let i = 1; i < us.length; i++) assert(us[i] - us[i - 1] >= 59, 'gantries are not stacked');
  }
});

test('route shields parse like real Texas signs', () => {
  assert.deepEqual(parseShield('PGBT W'), { kind: 'TOLL', num: 'PGBT', dir: 'WEST' });
  assert.deepEqual(parseShield('I-635'), { kind: 'I', num: '635', dir: '' });
  assert.equal(parseShield('SH 78').kind, 'SH');
  assert(crossings.every(c => Math.abs(loopDelta(c.s, MEET.junction)) > 300));
  assert.equal(wrap(-1), LOOP_LENGTH - 1);
});
