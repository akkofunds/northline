// The Dallas loop: real centerline + a Texas-style freeway cross-section.
// Coordinates: s = arc length along the loop (counter-clockwise, westbound PGBT
// at s = 0 by Sachse), d = metres to the right of that travel direction.
// Direction 0 drives +s on the d > 0 side; direction 1 drives -s on d < 0.
import { MAP } from './map-data.js';
import { buildSamples, createFrame, decodePoints } from './road-geometry.js';

export const frame = createFrame(buildSamples(decodePoints(MAP.points)));
export const LOOP_LENGTH = frame.length;
export const wrap = frame.wrap, loopDelta = frame.delta;
export const MILE = 1609.344;

// Cross-section, metres from the median centreline (one side; mirrored for dir 1).
export const XS = {
  barrier: 0.35,        // half-width of the concrete median barrier
  inner: 3.0,           // inside shoulder -> lane 0 left edge
  lane: 3.65,
  lanes: 4,
  mainEdge: 3.0 + 4 * 3.65,  // 17.6, right edge line
  shoulder: 3.0 + 4 * 3.65 + 3.0, // 20.6, paved outside shoulder edge
  frontInner: 38,       // frontage road left edge
  frontLane: 3.6,
  frontOuter: 38 + 2 * 3.6, // 45.2
  curb: 46.6,           // sidewalk / property line: hard boundary
};
export const laneCenter = lane => XS.inner + (lane + .5) * XS.lane;
export const frontageCenter = lane => XS.frontInner + (lane + .5) * XS.frontLane;
// Lateral position for a lane in road (s, d) coordinates.
export const laneD = (dir, lane) => (dir ? -1 : 1) * (lane < 4 ? laneCenter(lane) : frontageCenter(lane - 4));
// Direction-local coordinates: u increases along travel, e is right of travel.
export const toU = (dir, s) => dir ? -s : s;
export const toE = (dir, d) => dir ? -d : d;

const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

// ---------------- Exits, entrances and the Sachse Meet interchange ----------------
export const MEET = { junction: 0, exitGore: LOOP_LENGTH - 560, entranceMerge: 520 };
export const exits = MAP.exits.map(([dir, s, num, shields, streets, freeway]) => ({
  dir, s, num, shields: shields ? shields.split(';') : [], streets: streets ? streets.split(';') : [],
  freeway: !!freeway || (shields || '').split(';').some(x => /^(I-|US |DNT|SH 1(14|61|83))/.test(x)), meet: false
}));
exits.push({ dir: 0, s: MEET.exitGore, num: '', shields: [], streets: ['Sachse Meet', 'Car Hangout'], freeway: false, meet: true });
const entranceList = MAP.entrances.map(([dir, s]) => ({ dir, s }));
entranceList.push({ dir: 0, s: MEET.entranceMerge, meet: true });

// A ramp is described in direction-local (u, e) coordinates.
function makeExitRamp(ex) {
  const g = toU(ex.dir, ex.s);
  return {
    dir: ex.dir, kind: 'exit', exit: ex, u0: g - 320, u1: g + 330, gore: g,
    aux(u) { // auxiliary deceleration lane width
      if (u < g - 320 || u > g + 20) return 0;
      return XS.lane * smooth((u - (g - 320)) / 90);
    },
    center(u) {
      if (u < g - 50 || u > g + 330) return null;
      return XS.mainEdge + XS.lane / 2 + (frontageCenter(0) - XS.mainEdge - XS.lane / 2) * smooth((u - (g - 50)) / 380);
    }
  };
}
function makeEntranceRamp(en) {
  const m = toU(en.dir, en.s);
  return {
    dir: en.dir, kind: 'entrance', entrance: en, u0: m - 380, u1: m + 320, gore: m,
    aux(u) {
      if (u < m - 120 || u > m + 320) return 0;
      return XS.lane * (1 - smooth((u - (m + 220)) / 100));
    },
    center(u) {
      if (u < m - 380 || u > m + 10) return null;
      return frontageCenter(0) + (XS.mainEdge + XS.lane / 2 - frontageCenter(0)) * smooth((u - (m - 380)) / 340);
    }
  };
}
export const ramps = [...exits.map(makeExitRamp), ...entranceList.map(makeEntranceRamp)];
const BUCKET = 500, buckets = new Map();
for (const r of ramps) {
  // Ramps are stored by s-buckets covering their whole extent.
  const sA = r.dir ? -r.u1 : r.u0, sB = r.dir ? -r.u0 : r.u1;
  for (let s = sA - BUCKET; s <= sB + BUCKET; s += BUCKET) {
    const b = Math.floor(wrap(s) / BUCKET);
    if (!buckets.has(b)) buckets.set(b, new Set());
    buckets.get(b).add(r);
  }
}
const empty = [];
export function rampsNear(s) { const set = buckets.get(Math.floor(wrap(s) / BUCKET)); return set ? set : empty; }
// u relative to a ramp, aware of the loop seam.
export function rampU(r, s) { const sg = r.dir ? -r.gore : r.gore; return r.gore + (r.dir ? -1 : 1) * loopDelta(s, sg); }

// ---------------- Surfaces ----------------
export const SURFACE = { ROAD: 0, SHOULDER: 1, GRASS: 2, FRONTAGE: 3, RAMP: 4, WALL: 5, RUMBLE: 6 };
export function surfaceAt(s, d) {
  const dir = d < 0 ? 1 : 0, e = Math.abs(d);
  if (e < XS.barrier) return SURFACE.WALL;
  if (e > XS.curb) return SURFACE.WALL;
  if (e < XS.mainEdge) return e < XS.inner && e > XS.inner - .5 ? SURFACE.RUMBLE : (e < XS.inner ? SURFACE.SHOULDER : SURFACE.ROAD);
  for (const r of rampsNear(s)) {
    if (r.dir !== dir) continue;
    const u = rampU(r, s);
    if (u < r.u0 || u > r.u1) continue;
    const w = r.aux(u);
    if (w > .2 && e < XS.mainEdge + w) return SURFACE.ROAD;
    const c = r.center(u);
    if (c !== null && Math.abs(e - c) < 2.6) return SURFACE.RAMP;
  }
  if (e < XS.shoulder) return e < XS.mainEdge + .6 ? SURFACE.RUMBLE : SURFACE.SHOULDER;
  if (e > XS.frontInner - .6 && e < XS.frontOuter + .8) return SURFACE.FRONTAGE;
  return e < XS.frontInner ? SURFACE.GRASS : SURFACE.SHOULDER;
}
export const GRIP = [1, .96, .52, 1, 1, .5, .93];
export const ROLLING = [0, .004, .09, 0, 0, .2, .02];

// ---------------- Names, limits and places ----------------
function lastBefore(list, s) { let found = list[list.length - 1]; for (const item of list) { if (item.s <= s) found = item; else break; } return found; }
export function roadAt(s, dir = 0) { const r = lastBefore(MAP.roads, wrap(s)); return { ref: r.ref, name: r.name, cardinal: r.dir[dir] }; }
export function speedLimitAt(s) { return lastBefore(MAP.speed, wrap(s)).mph; }
export function placeAt(s) { return lastBefore(MAP.places, wrap(s)).name; }
// Cross streets. The Sachse Meet interchange replaces the street at s = 0.
export const crossings = MAP.crossings.map(([s, angle, name, rank, over]) => ({ s, angle, name, rank, over: !!over, bridge: !!over || rank >= 4 }))
  .filter(c => Math.abs(loopDelta(c.s, MEET.junction)) > 300)
  // Over a tight interchange curve a straight overpass would cut across the
  // freeway's own ramps; those crossings are interchange ramps in reality.
  .filter(c => !c.bridge || turnAcross(c.s, 200) < .8);
function turnAcross(s, half) {
  const h0 = frame.at(s - half).heading, h1 = frame.at(s + half).heading;
  return Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0)));
}
export const places = MAP.places;
export const roads = MAP.roads;
export const ATTRIBUTION = 'Map data © OpenStreetMap contributors (ODbL)';

// Next exit ahead for a direction, with distance in metres.
export function nextExit(dir, s, minAhead = 0) {
  let best = null, bestGap = Infinity;
  for (const ex of exits) {
    if (ex.dir !== dir) continue;
    const gap = dir ? loopDelta(s, ex.s) : loopDelta(ex.s, s);
    const ahead = gap < minAhead ? gap + LOOP_LENGTH : gap;
    if (ahead >= minAhead && ahead < bestGap) { bestGap = ahead; best = ex; }
  }
  return best ? { exit: best, distance: bestGap } : null;
}

// ---------------- Guide-sign plan ----------------
// Advance guide signs at 2 mi, 1 mi and 1/2 mi, then an EXIT ONLY sign at the
// start of the deceleration lane and a gore sign. A distance sign is skipped if
// another exit's gore lies between it and its exit (as on real freeways).
export function planSigns() {
  const signs = [];
  for (const dir of [0, 1]) {
    const list = exits.filter(e => e.dir === dir).sort((a, b) => toU(dir, a.s) - toU(dir, b.s));
    list.forEach((ex, i) => {
      const prev = list[(i - 1 + list.length) % list.length];
      const gu = toU(dir, ex.s);
      const spacing = wrap(toU(dir, ex.s) - toU(dir, prev.s)) || LOOP_LENGTH;
      for (const [miles, label] of [[2, '2 MILES'], [1, '1 MILE'], [.5, '1/2 MILE']]) {
        const back = miles * MILE;
        if (back + 140 > spacing && !ex.meet) continue; // the hangout exit is always signed
        signs.push({ dir, u: gu - back, s: wrap(dir ? -(gu - back) : gu - back), kind: 'advance', exit: ex, distance: back, label, overhead: ex.freeway || ex.meet || miles === 1 });
      }
      signs.push({ dir, u: gu - 300, s: wrap(dir ? -(gu - 300) : gu - 300), kind: 'exitonly', exit: ex, distance: 300, label: 'EXIT ONLY', overhead: true });
      signs.push({ dir, u: gu + 25, s: wrap(dir ? -(gu + 25) : gu + 25), kind: 'gore', exit: ex, distance: 0, label: '', overhead: false });
    });
  }
  return signs.sort((a, b) => a.s - b.s);
}
export function signText(sign) {
  const ex = sign.exit;
  return { tab: ex.num ? 'EXIT ' + ex.num : (ex.meet ? 'EXIT' : ''), shields: ex.shields, streets: ex.streets, bottom: sign.label, meet: ex.meet };
}
