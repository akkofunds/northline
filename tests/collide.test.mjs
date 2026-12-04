import test from 'node:test';
import assert from 'node:assert/strict';
import { createCar, forwardVector } from '../public/vehicle.js';
import { collideStatic, rectOverlap, bridgeSpec, bridgeColumns, surfaceUnder, poleCircles, parkedRects } from '../public/collide.js';
import { frame, XS, crossings, SURFACE } from '../public/road.js';
import { SPAWN, LOT, CONNECTOR, POLES, worldToMeet, meetToWorld, lotOutside, connectorOutside, MEET_FRAME } from '../public/meet.js';

function carAt(s, d, headingOffset = 0, speed = 0) {
  const p = frame.toWorld(s, d), c = createCar(p.x, p.z, frame.at(s).heading + headingOffset);
  c.u = speed; return c;
}

test('the median barrier stops a car and pushes it back into its lanes', () => {
  const c = carAt(40000, 1.2, -.25, 30);
  let hits = 0;
  for (let i = 0; i < 60; i++) {
    hits += collideStatic(c, 40000).length;
    const f = forwardVector(c.heading); c.x += f.x * c.u / 120; c.z += f.z * c.u / 120;
  }
  const d = frame.project(c.x, c.z, 40000).d;
  assert(hits > 0, 'contact registered');
  assert(d > XS.barrier, `car stays on its side (d=${d.toFixed(2)})`);
});

test('rectangles overlap with a separating normal', () => {
  const a = { x: 0, z: 0, heading: 0, length: 4.7, width: 1.9 }, b = { x: 1.5, z: 0, heading: 0, length: 4.7, width: 1.9 };
  const hit = rectOverlap(a, b);
  assert(hit && hit.depth > .3 && hit.depth < .5 && Math.abs(hit.nx) > .99);
  assert.equal(rectOverlap(a, { ...b, x: 3 }), null);
});

test('bridge piers stand in the median and between the shoulders and frontage roads', () => {
  for (const c of crossings.filter(c => c.bridge)) {
    for (const col of bridgeColumns(bridgeSpec(c))) {
      const d = frame.project(col.x, col.z, c.s).d, a = Math.abs(d);
      assert(a < XS.barrier + .5 || (a > XS.shoulder + .5 && a < XS.frontInner - .5) || a > XS.curb, `${c.name}: column at d=${d.toFixed(1)}`);
    }
  }
});

test('surfaces under the car: lanes, grass verge and the meet lot', () => {
  const lane = frame.toWorld(25000, 9), verge = frame.toWorld(25000, (XS.shoulder + XS.frontInner) / 2);
  assert.equal(surfaceUnder(lane.x, lane.z, 25000), SURFACE.ROAD);
  assert.equal(surfaceUnder(verge.x, verge.z, 25000), SURFACE.GRASS);
});

test('the Sachse Meet: spawn in the lot, a clear way out, connector to the frontage road', () => {
  const m = worldToMeet(SPAWN.x, SPAWN.z);
  assert(lotOutside(SPAWN.x, SPAWN.z).depth < -5, 'spawn is inside the lot');
  assert(Math.abs(SPAWN.heading - MEET_FRAME.heading) < 1e-9);
  // Nothing solid on the drive from the spawn to the lot gate.
  for (let a = m.a; a < LOT.a1 - 4; a += .5) {
    const p = meetToWorld(a, m.b);
    for (const pole of poleCircles) assert(Math.hypot(pole.x - p.x, pole.z - p.z) > 2.5, 'pole in the spawn aisle');
    for (const r of parkedRects) assert(Math.hypot(r.x - p.x, r.z - p.z) > 3, 'parked car in the spawn aisle');
  }
  assert(POLES.length >= 8);
  const end = CONNECTOR.at(-1), start = CONNECTOR[0];
  assert(end.b > XS.frontOuter - 8 && end.b < XS.curb + 2, 'connector meets the westbound frontage road');
  assert(lotOutside(start.x, start.z).depth < 0, 'connector starts inside the lot');
  const mid = CONNECTOR[Math.floor(CONNECTOR.length / 2)];
  assert(connectorOutside(mid.x, mid.z).depth < 0);
});

test('a car far outside its carriageway is brought back without blowing up', () => {
  const c = carAt(21050, -10.3, Math.PI);
  let s = 21050;
  for (let i = 0; i < 240; i++) {
    collideStatic(c, s);
    const p = frame.project(c.x, c.z, s); s = p.s;
    assert(Number.isFinite(c.x) && Number.isFinite(c.z) && Math.abs(p.d) < 30, `step ${i}: d=${p.d}`);
  }
  const d = frame.project(c.x, c.z, s).d;
  assert(d > XS.barrier - .05 && d < XS.inner + 2, `settles beside the barrier (d=${d.toFixed(2)})`);
});

test('scraping the barrier pushes out by the overlap, not several times over', () => {
  const c = carAt(40000, 1.0, 0);
  const d0 = frame.project(c.x, c.z, 40000).d;
  collideStatic(c, 40000);
  const d1 = frame.project(c.x, c.z, 40000).d;
  assert(d1 - d0 > .2 && d1 - d0 < .45, `pushed ${(d1 - d0).toFixed(3)} m`);
});
