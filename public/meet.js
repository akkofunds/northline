// Sachse Meet: the car hangout at the start, its connector road to the
// westbound PGBT frontage road, and what is solid there. Pure data/maths so
// both the renderer and the physics use the same layout.
import { frame, XS } from './road.js';

const base = frame.at(0);
// Local frame at the junction: a = along westbound travel, b = to the right (north).
export const MEET_FRAME = { x: base.x, z: base.z, tx: base.tx, tz: base.tz, nx: base.nx, nz: base.nz, heading: base.heading };
export function meetToWorld(a, b) { return { x: base.x + base.tx * a + base.nx * b, z: base.z + base.tz * a + base.nz * b }; }
export function worldToMeet(x, z) { const dx = x - base.x, dz = z - base.z; return { a: dx * base.tx + dz * base.tz, b: dx * base.nx + dz * base.nz }; }

export const LOT = { a0: -290, a1: -140, b0: 185, b1: 285 };
export const ROAD_HALF = 4.6;

// Connector road (the green line): lot gate -> frontage road junction.
function bezier(p0, p1, p2, p3, n) {
  const out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}
const curve = [
  ...bezier([-150, 200], [-100, 200], [-30, 175], [-8, 120], 24),
  ...bezier([-8, 120], [-2, 100], [0, 80], [0, XS.frontInner + 2], 10).slice(1),
];
export const CONNECTOR = curve.map(([a, b]) => ({ a, b, ...meetToWorld(a, b) }));

// Parked cars for the meet, in local (a, b) with heading offset (rad).
function seeded(seed) { return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
const rnd = seeded(9127);
export const STALL_ROWS = [196, 207, 236, 247, 268, 279];
export const PARKED = [];
STALL_ROWS.forEach((b, row) => {
  for (let a = LOT.a0 + 8; a < LOT.a1 - 12; a += 2.9) {
    const busy = row < 4 ? .62 : .35;
    if (rnd() > busy) continue;
    if (row === 2 && a > -190 && a < -160) continue; // keep the spawn aisle clear
    const facing = row % 2 ? 0 : Math.PI;
    PARKED.push({ a: a + (rnd() - .5) * .3, b: b + (row % 2 ? -.2 : .2), yaw: facing + (rnd() - .5) * .06, type: [0, 0, 1, 2, 3, 0, 1, 2][Math.floor(rnd() * 8)], color: Math.floor(rnd() * 16) });
  }
});
export const POLES = [];
// Light poles stand along the long edges, clear of the cruising aisles.
for (let a = LOT.a0 + 15; a < LOT.a1 - 10; a += 30) for (const b of [LOT.b0 + 4, LOT.b1 - 2]) POLES.push({ a, b });
export const SPAWN = (() => { const p = meetToWorld(-175, 221.5); return { x: p.x, z: p.z, heading: base.heading }; })();

// Signed distance outside the lot rectangle with the push normal (world).
export function lotOutside(x, z) {
  const { a, b } = worldToMeet(x, z);
  const da = Math.max(LOT.a0 - a, a - LOT.a1), db = Math.max(LOT.b0 - b, b - LOT.b1);
  const out = Math.max(da, db);
  if (out <= 0) return { depth: out, nx: 0, nz: 0 };
  // Normal points back inside along the most violated axis.
  let na = 0, nb = 0;
  if (da >= db) na = a < LOT.a0 ? 1 : -1; else nb = b < LOT.b0 ? 1 : -1;
  return { depth: out, nx: base.tx * na + base.nx * nb, nz: base.tz * na + base.nz * nb };
}
export function connectorOutside(x, z) {
  let best = Infinity, bx = 0, bz = 0;
  for (let i = 0; i < CONNECTOR.length - 1; i++) {
    const p = CONNECTOR[i], q = CONNECTOR[i + 1], vx = q.x - p.x, vz = q.z - p.z;
    const t = Math.max(0, Math.min(1, ((x - p.x) * vx + (z - p.z) * vz) / (vx * vx + vz * vz)));
    const cx = p.x + vx * t, cz = p.z + vz * t, d = Math.hypot(x - cx, z - cz);
    if (d < best) { best = d; bx = cx; bz = cz; }
  }
  const depth = best - ROAD_HALF;
  return { depth, nx: best > 1e-6 ? (bx - x) / best : 0, nz: best > 1e-6 ? (bz - z) / best : 0 };
}
export const MEET_RADIUS = 420; // within this distance of the junction, meet areas are considered
export function nearMeet(x, z) { return Math.hypot(x - base.x, z - base.z) < MEET_RADIUS + 80; }
