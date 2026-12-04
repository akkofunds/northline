import test from 'node:test';
import assert from 'node:assert/strict';
import { TrafficSim, TYPES, MAIN_LANES, carPose } from '../public/traffic.js';
import { loopDelta, speedLimitAt } from '../public/road.js';

const MPH = .44704;
function run(seconds, density = 10.5, player = { id: 'p', s: 30000, d: 7, vs: 30 }) {
  const sim = new TrafficSim({ seed: 7, density });
  const stats = { changes: 0, minGap: Infinity, maxSpeed: 0, truckLeft: 0, braking: 0 };
  const lanes = new Map();
  for (let t = 0; t < seconds; t += 1 / 30) {
    player.s += player.vs / 30;
    sim.step(1 / 30, [player]);
    for (const c of sim.cars) {
      const prev = lanes.get(c.id);
      if (prev !== undefined && prev !== c.lane) stats.changes++;
      lanes.set(c.id, c.lane);
      stats.maxSpeed = Math.max(stats.maxSpeed, c.v / (speedLimitAt(c.s) * MPH));
      if (TYPES[c.type].truck && c.lane === 0) stats.truckLeft++;
      if (c.braking) stats.braking++;
    }
    // Bumper gaps between cars in the same lane and direction.
    for (const dir of [0, 1]) for (let lane = 0; lane < MAIN_LANES; lane++) {
      const list = sim.cars.filter(c => c.dir === dir && c.lane === lane && !c.lc && !c.hazard && Math.abs(loopDelta(c.s, player.s)) < 900).sort((a, b) => a.s - b.s);
      for (let i = 1; i < list.length; i++) stats.minGap = Math.min(stats.minGap, list[i].s - list[i - 1].s - (list[i].len + list[i - 1].len) / 2);
    }
  }
  return { sim, stats };
}

test('traffic fills four lanes each way around the player', () => {
  const { sim } = run(2);
  const near = sim.cars.filter(c => Math.abs(loopDelta(c.s, 30000)) < 800);
  for (const dir of [0, 1]) for (let lane = 0; lane < MAIN_LANES; lane++) assert(near.some(c => c.dir === dir && c.lane === lane), `dir ${dir} lane ${lane}`);
  assert(near.length > 60 && near.length < 260, `${near.length} cars within 800 m`);
});

test('drivers keep their distance, change lanes, brake and stay near the limit', () => {
  const { stats } = run(60);
  assert(stats.minGap > 1, `closest bumper gap ${stats.minGap.toFixed(2)} m`);
  assert(stats.changes > 10, `${stats.changes} lane changes in a minute`);
  assert(stats.braking > 0);
  assert(stats.maxSpeed < 1.35, 'nobody runs far above the limit');
  assert.equal(stats.truckLeft, 0, 'trucks keep out of the left lane');
});

test('a hit car slows down with its hazards on, and snapshots are compact', () => {
  const sim = new TrafficSim({ seed: 3 });
  sim.step(1 / 30, [{ id: 'p', s: 5000, d: 7, vs: 30 }]);
  const car = sim.cars.find(c => Math.abs(loopDelta(c.s, 5000)) < 300 && c.v > 10);
  sim.hit(car.id, -8, .6);
  assert(car.hazard > 0);
  sim.step(1, [{ id: 'p', s: 5000, d: 7, vs: 30 }]);
  assert(sim.flags(car) & 8);
  const snap = sim.snapshot(5000, 500);
  assert(snap.length > 10 && snap.every(r => r.length === 9));
  const pose = carPose(car);
  assert(Number.isFinite(pose.x) && Number.isFinite(pose.heading));
});

test('cars far from every player are removed', () => {
  const sim = new TrafficSim({ seed: 5 });
  sim.step(1 / 30, [{ id: 'a', s: 1000, d: 7, vs: 0 }]);
  const before = sim.cars.length;
  for (let i = 0; i < 20; i++) sim.step(1 / 30, [{ id: 'a', s: 60000, d: 7, vs: 0 }]);
  assert(sim.cars.every(c => Math.abs(loopDelta(c.s, 60000)) < 1700));
  assert(before > 0 && sim.cars.length > 0);
});
