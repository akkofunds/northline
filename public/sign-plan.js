// Where every roadside and overhead sign goes along the loop. Pure data (no
// canvas), so it can be checked in Node. Signs avoid ramps and bridges by
// sliding a little along the road, like real sign placement does.
import { frame, XS, LOOP_LENGTH, wrap, loopDelta, rampsNear, rampU, ramps, toU, crossings, planSigns, signText, speedLimitAt, roadAt, places, MILE, MEET } from './road.js';
import { bridgeSpec, DECK } from './collide.js';

export const CHUNK = 250;
const SPECS = new Map(crossings.map(c => [c, bridgeSpec(c)]));
export const crossingSpec = c => SPECS.get(c);

// Is an auxiliary lane or ramp of this direction within [e0, e1] at s?
export function rampBusy(dir, s, e0, e1) {
  for (const r of rampsNear(s)) {
    if (r.dir !== dir) continue;
    const u = rampU(r, s);
    if (u < r.u0 - 25 || u > r.u1 + 25) continue;
    const w = r.aux(u);
    if (w > .1 && e0 < XS.mainEdge + w + 3) return true;
    const c = r.center(u);
    if (c !== null && e1 > c - 3.6 && e0 < c + 3.6) return true;
  }
  return false;
}
// Is (s, d) under or next to an overpass / street?
const tmp = {};
export function bridgeBusy(s, d, margin = 10) {
  frame.toWorld(s, d, tmp);
  for (const c of crossings) {
    if (Math.abs(loopDelta(c.s, s)) > 320) continue;
    const sp = SPECS.get(c), rx = tmp.x - sp.x, rz = tmp.z - sp.z;
    if (Math.abs(rx * -sp.qz + rz * sp.qx) < sp.width / 2 + margin) return true;
    if (sp.fly && Math.abs(rx * -sp.fly.qz + rz * sp.fly.qx) < sp.fly.width / 2 + margin) return true;
  }
  return false;
}

// Places ahead of a driver, nearest first: [{name, dist}].
const SKIP_PLACES = new Set(['Hebron']);
export function placesAhead(dir, s) {
  const out = [];
  places.forEach((p, i) => {
    if (dir === 0) out.push({ name: p.name, dist: wrap(p.s - s) });
    else { const prev = places[(i - 1 + places.length) % places.length]; out.push({ name: prev.name, dist: wrap(s - p.s) }); }
  });
  const seen = new Set();
  return out.sort((a, b) => a.dist - b.dist).filter(p => !SKIP_PLACES.has(p.name) && !seen.has(p.name) && seen.add(p.name));
}
export function controlCity(dir, s) {
  const p = placesAhead(dir, s).find(q => q.dist > 6000);
  return p ? p.name : 'Dallas';
}
export function routeShield(dir, s) { const r = roadAt(s, dir); return r.ref + ' ' + r.cardinal[0]; }

let PLAN = null;
// Placement: {dir, s, type: gantry|ground|small|gore, e, postE, panels: [{spec, anchor, align}]}
export function signPlan() {
  if (PLAN) return PLAN;
  const list = [], taken = [[], []];
  const close = (dir, u, gap) => taken[dir].some(v => Math.abs(loopDelta(u, v)) < gap);
  const place = (dir, s0, { shift = 0, gap = 0, ok = () => true }) => {
    for (let k = 0; k <= 2 * Math.ceil(shift / 25); k++) {
      const off = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 25;
      const u = wrap(toU(dir, s0) + off), s = wrap(dir ? -u : u);
      if (ok(s) && !close(dir, u, gap)) { taken[dir].push(u); return s; }
    }
    return null;
  };
  const sideFree = (dir, e0, e1) => s => !rampBusy(dir, s, e0, e1) && !bridgeBusy(s, (dir ? -1 : 1) * (e0 + e1) / 2, 14);
  const gantryFree = (dir, postE) => s => !rampBusy(dir, s, postE - 1.2, postE + 1.2) && [0, postE / 2, postE].every(e => !bridgeBusy(s, (dir ? -1 : 1) * e, 12));

  // Exit guide signs (2 mi, 1 mi, 1/2 mi, EXIT ONLY, gore).
  for (const sg of planSigns()) {
    const { dir, exit } = sg, text = signText(sg);
    const guide = { kind: 'guide', tab: text.tab, shields: text.shields, streets: text.streets, bottom: sg.label };
    if (sg.kind === 'gore') {
      const ramp = ramps.find(r => r.kind === 'exit' && r.exit === exit);
      for (let u = ramp.gore + 30; u < ramp.gore + 240; u += 5) {
        const c = ramp.center(u);
        if (c === null) break;
        if (c - 2.75 - XS.shoulder >= 2.6) { list.push({ dir, s: wrap(dir ? -u : u), type: 'gore', e: (XS.shoulder + c - 2.75) / 2, panels: [{ spec: { kind: 'gore', num: exit.num } }] }); break; }
      }
      continue;
    }
    if (sg.kind === 'exitonly') {
      const postE = XS.mainEdge + XS.lane + 4.2;
      const s = place(dir, sg.s, { shift: 50, gap: 60, ok: gantryFree(dir, postE + 3) });
      if (s !== null) list.push({ dir, s, type: 'gantry', postE, exit, panels: [{ spec: { ...guide, exitOnly: true, bottom: 'EXIT ONLY' }, anchor: postE - .8, align: 'right' }] });
      continue;
    }
    if (sg.overhead) {
      const postE = XS.shoulder + 1.6;
      const s = place(dir, sg.s, { shift: 100, gap: 140, ok: gantryFree(dir, postE) });
      if (s === null) continue;
      const panels = [{ spec: guide, anchor: XS.mainEdge + .6, align: 'right' }];
      if (!exit.meet) panels.push({ spec: { kind: 'guide', tab: '', shields: [routeShield(dir, s)], streets: [controlCity(dir, s)], bottom: '' }, anchor: XS.inner + .2, align: 'left', optional: true });
      list.push({ dir, s, type: 'gantry', postE, exit, panels });
    } else {
      const s = place(dir, sg.s, { shift: 100, gap: 140, ok: sideFree(dir, XS.shoulder, XS.shoulder + 14) });
      if (s !== null) list.push({ dir, s, type: 'ground', e: XS.shoulder + 1.8, exit, panels: [{ spec: guide }] });
    }
  }

  for (const dir of [0, 1]) {
    const atU = u => wrap(dir ? -u : u);
    // Distance signs after the meet entrance and every 16 km.
    const distance = s0 => {
      const s = place(dir, s0, { shift: 400, gap: 160, ok: sideFree(dir, XS.shoulder, XS.shoulder + 10) });
      if (s === null) return;
      const rows = placesAhead(dir, s).filter(p => p.dist > 2500).slice(0, 3).map(p => [p.name, Math.max(1, Math.round(p.dist / MILE))]);
      list.push({ dir, s, type: 'ground', e: XS.shoulder + 1.8, panels: [{ spec: { kind: 'distance', rows } }] });
    };
    if (dir === 0) distance(MEET.entranceMerge + 900);
    for (let u = 8000; u < LOOP_LENGTH - 2000; u += 16000) distance(atU(u));
    // Route confirmation markers.
    for (let u = 3500; u < LOOP_LENGTH; u += 10000) {
      const s = place(dir, atU(u), { shift: 300, gap: 120, ok: sideFree(dir, XS.shoulder, XS.shoulder + 3) });
      if (s !== null) { const r = roadAt(s, dir); list.push({ dir, s, type: 'small', e: XS.shoulder + 2, panels: [{ spec: { kind: 'route', shield: r.ref, cardinal: r.cardinal } }] }); }
    }
    // Speed limits: every 7 km and where the limit changes.
    const speedAt = [];
    for (let u = 1500; u < LOOP_LENGTH; u += 7000) speedAt.push(atU(u));
    let last = speedLimitAt(atU(0));
    for (let u = 0; u < LOOP_LENGTH; u += 100) { const v = speedLimitAt(atU(u)); if (v !== last) { speedAt.push(atU(u + 150)); last = v; } }
    for (const s0 of speedAt) {
      const s = place(dir, s0, { shift: 300, gap: 120, ok: sideFree(dir, XS.shoulder, XS.shoulder + 3) });
      if (s !== null) list.push({ dir, s, type: 'small', e: XS.shoulder + 2, panels: [{ spec: { kind: 'speed', mph: speedLimitAt(s) } }] });
    }
    // City limits.
    places.forEach((p, i) => {
      const name = dir === 0 ? p.name : places[(i - 1 + places.length) % places.length].name;
      if (SKIP_PLACES.has(name) || p.s === 0) return;
      const s = place(dir, p.s, { shift: 200, gap: 100, ok: sideFree(dir, XS.shoulder, XS.shoulder + 4) });
      if (s !== null) list.push({ dir, s, type: 'small', e: XS.shoulder + 2.2, panels: [{ spec: { kind: 'city', text: name } }] });
    });
    // Mile markers.
    for (let m = 1; m * MILE < LOOP_LENGTH - 200; m++) {
      const s = place(dir, atU(m * MILE), { shift: 50, gap: 0, ok: sideFree(dir, XS.shoulder, XS.shoulder + 2) });
      if (s !== null) list.push({ dir, s, type: 'small', e: XS.shoulder + 1.2, panels: [{ spec: { kind: 'mile', mile: m } }] });
    }
  }
  const buckets = new Map();
  for (const p of list) { const i = Math.floor(wrap(p.s) / CHUNK); if (!buckets.has(i)) buckets.set(i, []); buckets.get(i).push(p); }
  PLAN = { list, buckets };
  return PLAN;
}
export { DECK };
