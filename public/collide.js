// Static world collision for the player: median barrier, frontage curb,
// the meet lot and connector road, overpass columns and parked cars.
import { frame, XS, crossings, wrap, loopDelta, LOOP_LENGTH, surfaceAt, SURFACE, GRIP, ROLLING } from './road.js';
import { lotOutside, connectorOutside, nearMeet, PARKED, POLES, meetToWorld, MEET_FRAME } from './meet.js';
import { CAR, applyContact, carCorners, forwardVector, rightVector } from './vehicle.js';

// ---- Oriented rectangles (SAT). Normal points from b toward a. ----
export function rectOverlap(a, b) {
  const axes = [forwardVector(a.heading), rightVector(a.heading), forwardVector(b.heading), rightVector(b.heading)];
  const dx = a.x - b.x, dz = a.z - b.z;
  let depth = Infinity, nx = 0, nz = 0;
  for (const ax of axes) {
    const ra = extent(a, ax), rb = extent(b, ax), sep = dx * ax.x + dz * ax.z;
    const pen = ra + rb - Math.abs(sep);
    if (pen <= 0) return null;
    if (pen < depth) { depth = pen; const sg = sep < 0 ? -1 : 1; nx = ax.x * sg; nz = ax.z * sg; }
  }
  return { depth, nx, nz };
}
function extent(o, ax) {
  const f = forwardVector(o.heading), r = rightVector(o.heading);
  return Math.abs(f.x * ax.x + f.z * ax.z) * o.length / 2 + Math.abs(r.x * ax.x + r.z * ax.z) * o.width / 2;
}
// Deepest point of rectangle a toward b along -normal (contact point).
export function contactPoint(a, hit) {
  const f = forwardVector(a.heading), r = rightVector(a.heading);
  let min = Infinity; const pts = [];
  for (const [lf, lr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = a.x + f.x * lf * a.length / 2 + r.x * lr * a.width / 2, z = a.z + f.z * lf * a.length / 2 + r.z * lr * a.width / 2;
    const p = x * hit.nx + z * hit.nz; pts.push({ x, z, p }); min = Math.min(min, p);
  }
  const deep = pts.filter(q => q.p < min + .08);
  return { x: deep.reduce((t, q) => t + q.x, 0) / deep.length, z: deep.reduce((t, q) => t + q.z, 0) / deep.length };
}

// ---- Overpass geometry from crossing data (shared with the renderer). ----
// Piers run parallel to the freeway (skewed bridges), so columns sit at fixed
// offsets: in the median barrier and on the grass between main lanes and the
// frontage road. Freeway-to-freeway crossings add a high flyover ramp.
export const DECK = { top: 7.2, depth: 1.5, flyTop: 14.6, approach: 110 };
export function bridgeSpec(c) {
  const p = frame.at(c.s), ca = Math.cos(c.angle), sa = Math.sin(c.angle);
  const qx = p.tx * ca - p.tz * sa, qz = p.tz * ca + p.tx * sa; // crossing road direction
  const width = c.rank >= 5 ? 24 : c.rank >= 3 ? 17 : 12.5;
  const sin = Math.abs(sa) < .3 ? .3 * Math.sign(sa || 1) : sa;
  const spec = { c, x: p.x, z: p.z, qx, qz, tx: p.tx, tz: p.tz, nx: p.nx, nz: p.nz, sin, width, half: 62 / Math.abs(sin), bridge: c.bridge, fly: null };
  if (c.bridge && c.rank >= 5) {
    let a2 = c.angle + .55;
    if (Math.abs(Math.sin(a2)) < .45) a2 = c.angle - .55;
    const c2 = Math.cos(a2), s2 = Math.sin(a2);
    spec.fly = { qx: p.tx * c2 - p.tz * s2, qz: p.tz * c2 + p.tx * s2, sin: s2, width: 9, half: 62 / Math.abs(s2) };
  }
  return spec;
}
export function bridgeColumns(spec) {
  const cols = [];
  if (!spec.bridge) return cols;
  const deck = (q, sin, width, r, high) => {
    for (const d of [0, -28, 28]) {
      // Find where the deck centreline is really at offset d (the freeway may curve).
      let lam = d / sin, cx = 0, cz = 0, s = spec.c.s, err = Infinity;
      for (let it = 0; it < 6 && Math.abs(err) > .05; it++) {
        cx = spec.x + q.qx * lam; cz = spec.z + q.qz * lam;
        const pr = frame.project(cx, cz, s, 200);
        s = pr.s; err = d - pr.d; lam += err / sin;
      }
      if (Math.abs(err) > 1) continue;
      const t = frame.at(s), along = Math.max(0, width / 2 - 1.6) / Math.abs(sin);
      const ks = width > 10 ? [-1, 0, 1] : [0];
      for (const k of ks) cols.push({ x: cx + t.tx * along * k, z: cz + t.tz * along * k, r, d, high, lam, along: along * k });
    }
  };
  deck(spec, spec.sin, spec.width, .75, false);
  if (spec.fly) deck(spec.fly, spec.fly.sin, 3, 1.1, true);
  return cols;
}
const columnCache = new Map();
export function columnsNear(s) {
  const out = [];
  for (const c of crossings) {
    if (!c.bridge || Math.abs(loopDelta(c.s, s)) > 260) continue;
    if (!columnCache.has(c)) columnCache.set(c, bridgeColumns(bridgeSpec(c)));
    for (const col of columnCache.get(c)) out.push(col);
  }
  return out;
}

// ---- Drivable area: right carriageway (+ frontage), meet lot, connector. ----
const proj = {};
export function boundaryPush(x, z, sHint) {
  frame.project(x, z, sHint, 150, proj);
  let corridor;
  if (proj.d < XS.barrier) corridor = { depth: XS.barrier - proj.d, sign: 1 };
  else if (proj.d > XS.curb) corridor = { depth: proj.d - XS.curb, sign: -1 };
  else return null;
  let best = null;
  if (nearMeet(x, z)) {
    const lot = lotOutside(x, z), con = connectorOutside(x, z);
    if (lot.depth <= 0 || con.depth <= 0) return null;
    best = lot.depth < con.depth ? lot : con;
  }
  const p = frame.at(proj.s);
  const cand = { depth: corridor.depth, nx: p.nx * corridor.sign, nz: p.nz * corridor.sign };
  if (corridor.sign < 0 && best && best.depth < cand.depth) return best;
  return cand;
}

// Surface grip/rolling under a point (meet areas are asphalt).
export function surfaceUnder(x, z, sHint) {
  frame.project(x, z, sHint, 150, proj);
  if (proj.d > XS.curb - .2 && nearMeet(x, z)) return SURFACE.FRONTAGE;
  return surfaceAt(proj.s, proj.d);
}

export const parkedRects = PARKED.map(p => { const w = meetToWorld(p.a, p.b); return { x: w.x, z: w.z, heading: MEET_FRAME.heading + p.yaw + Math.PI / 2, length: 4.7, width: 1.9 }; });
export const poleCircles = POLES.map(p => ({ ...meetToWorld(p.a, p.b), r: .45 }));

function circleHit(car, c, contacts, id) {
  // Closest point on the car rectangle to the circle centre.
  const f = forwardVector(car.heading), r = rightVector(car.heading);
  const dx = c.x - car.x, dz = c.z - car.z;
  const lf = Math.max(-CAR.length / 2, Math.min(CAR.length / 2, dx * f.x + dz * f.z));
  const lr = Math.max(-CAR.width / 2, Math.min(CAR.width / 2, dx * r.x + dz * r.z));
  const px = car.x + f.x * lf + r.x * lr, pz = car.z + f.z * lf + r.z * lr;
  const ex = px - c.x, ez = pz - c.z, dist = Math.hypot(ex, ez);
  if (dist >= c.r) return;
  const nx = dist > 1e-4 ? ex / dist : -f.x, nz = dist > 1e-4 ? ez / dist : -f.z;
  contacts.push({ id, impact: applyContact(car, px, pz, nx, nz, c.r - dist, null, .15, .4) });
}

// Resolve all static contacts for the player car; returns [{id, impact}].
export function collideStatic(car, sHint) {
  const contacts = [];
  for (let k = 0; k < 4; k++) {
    // Corners are recomputed after every push, so one push is never applied twice.
    const corner = carCorners(car)[k];
    const push = boundaryPush(corner.x, corner.z, sHint);
    if (push && push.depth > 0) contacts.push({ id: 'barrier', impact: applyContact(car, corner.x, corner.z, push.nx, push.nz, push.depth, null, .2, .3) });
  }
  for (const col of columnsNear(sHint)) {
    if (Math.abs(col.x - car.x) < 4 && Math.abs(col.z - car.z) < 4) circleHit(car, col, contacts, 'column');
  }
  if (nearMeet(car.x, car.z)) {
    const me = { x: car.x, z: car.z, heading: car.heading, length: CAR.length, width: CAR.width };
    parkedRects.forEach((p, i) => {
      if (Math.abs(p.x - car.x) > 7 || Math.abs(p.z - car.z) > 7) return;
      const hit = rectOverlap(me, p);
      if (hit) { const cp = contactPoint(me, hit); contacts.push({ id: 'parked-' + i, impact: applyContact(car, cp.x, cp.z, hit.nx, hit.nz, hit.depth, null, .2, .35) }); me.x = car.x; me.z = car.z; }
    });
    for (const pole of poleCircles) if (Math.abs(pole.x - car.x) < 4 && Math.abs(pole.z - car.z) < 4) circleHit(car, pole, contacts, 'pole');
  }
  return contacts;
}
export { LOOP_LENGTH, wrap, GRIP, ROLLING };
