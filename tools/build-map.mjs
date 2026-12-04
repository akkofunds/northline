// Builds public/map-data.js from OpenStreetMap data (ODbL, (c) OpenStreetMap contributors).
//
//   node tools/build-map.mjs
//
// Network responses are cached in tools/.osm-cache (git-ignored), so later runs
// are offline. The loop is PGBT west from Sachse -> SH 161 -> I-20 east ->
// I-635 north -> I-30 east -> PGBT north, back to Sachse (counter-clockwise).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSamples, createFrame, encodePoints, decodePoints } from '../public/road-geometry.js';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const cacheDir = path.join(root, 'tools', '.osm-cache');
fs.mkdirSync(cacheDir, { recursive: true });
const OVERPASS = 'https://maps.mail.ru/osm/tools/overpass/api/interpreter';

const WAYPOINTS = [[-96.6009556, 32.9486356], [-96.6672054, 32.9893866], [-96.7556563, 33.0005106], [-96.8594235, 32.996644], [-96.9328276, 32.9806275], [-96.980082, 32.8907308], [-97.0169309, 32.8420206], [-97.0182762, 32.8001457], [-97.023847, 32.7186665], [-96.9498785, 32.6705683], [-96.7933052, 32.6441359], [-96.6792529, 32.6787249], [-96.6154735, 32.7516045], [-96.6252711, 32.7943136], [-96.564819, 32.85257], [-96.5559024, 32.8970152], [-96.5618442, 32.9471608]];
// Local tangent plane: x east, z south (three.js), metres.
const LAT0 = 32.95, LON0 = -96.59;
const MLAT = 111132.92 - 559.82 * Math.cos(2 * LAT0 * Math.PI / 180) + 1.175 * Math.cos(4 * LAT0 * Math.PI / 180);
const MLON = 111412.84 * Math.cos(LAT0 * Math.PI / 180) - 93.5 * Math.cos(3 * LAT0 * Math.PI / 180);
const toXZ = (lon, lat) => [(lon - LON0) * MLON, -(lat - LAT0) * MLAT];
// Where the Sachse Meet connector reaches the westbound frontage road.
const MEET_JUNCTION = toXZ(-96.5835, 32.9478);

async function cached(name, fetcher) {
  const file = path.join(cacheDir, name);
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  console.log('fetching', name);
  const data = await fetcher();
  fs.writeFileSync(file, JSON.stringify(data));
  return data;
}
async function overpass(name, query) {
  return cached(name, async () => {
    const r = await fetch(OVERPASS, { method: 'POST', body: new URLSearchParams({ data: query }) });
    if (!r.ok) throw new Error(`Overpass ${r.status} for ${name}`);
    return r.json();
  });
}
function bearing(a, b) {
  const lat = (a[1] + b[1]) / 2 * Math.PI / 180, dx = (b[0] - a[0]) * Math.cos(lat), dy = b[1] - a[1];
  return (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
}
async function osrm(name, points) {
  return cached(name, async () => {
    const pts = [...points, points[0]], n = pts.length;
    const bearings = pts.map((_, i) => `${Math.round(bearing(i ? pts[i - 1] : pts[n - 2], i < n - 1 ? pts[i + 1] : pts[1]))},70`);
    const url = `https://router.project-osrm.org/route/v1/driving/${pts.map(p => p.map(v => v.toFixed(6)).join(',')).join(';')}?overview=full&geometries=geojson&steps=true&continue_straight=true&bearings=${bearings.join(';')}`;
    const r = await fetch(url);
    if (!r.ok) throw new Error('OSRM ' + r.status);
    return r.json();
  });
}

const forward = await osrm('route.json', WAYPOINTS);
const reverse = await osrm('route_rev.json', [...WAYPOINTS].reverse());
const fwdLine = forward.routes[0].geometry.coordinates.map(([lon, lat]) => toXZ(lon, lat));
const revLine = reverse.routes[0].geometry.coordinates.map(([lon, lat]) => toXZ(lon, lat));
const decimated = forward.routes[0].geometry.coordinates.filter((_, i) => i % 3 === 0);
const around = decimated.map(([lon, lat]) => `${lat.toFixed(5)},${lon.toFixed(5)}`).join(',');
const junctions = await overpass('junctions.json', '[out:json][timeout:90];node["highway"="motorway_junction"](32.62,-97.08,33.06,-96.50);out;');
const links = await overpass('links.json', '[out:json][timeout:120];way["highway"="motorway_link"](32.62,-97.08,33.06,-96.50);out tags geom;');
const crossings = await overpass('crossings.json', `[out:json][timeout:170];way["highway"~"^(motorway|trunk|primary|secondary|tertiary)$"](around:80,${around});out tags geom;`);
const places = await overpass('places.json', '[out:json][timeout:60];node["place"~"^(city|town)$"](32.55,-97.15,33.12,-96.45);out;');
const loopways = await overpass('loopways.json', '[out:json][timeout:90];(way["highway"="motorway"]["name"~"George Bush"](32.6,-97.1,33.1,-96.45);way["highway"="motorway"]["ref"~"I 20"](32.60,-97.05,32.72,-96.55);way["highway"="motorway"]["ref"~"I 635"](32.66,-96.70,32.93,-96.55);way["highway"="motorway"]["ref"~"I 30"](32.83,-96.62,32.93,-96.50););out tags geom;');

// --- Centerline: uniform 5 m resample, Gaussian smoothing, 20 m storage. ---
function resampleClosed(line, step) {
  const pts = line.filter((p, i) => i === 0 || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > .5);
  if (Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < 5) pts.pop();
  const n = pts.length, cum = [0];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; cum.push(cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = cum[n], count = Math.round(total / step), ds = total / count, out = [];
  let j = 0;
  for (let i = 0; i < count; i++) {
    const t = i * ds; while (cum[j + 1] < t) j++;
    const a = pts[j], b = pts[(j + 1) % n], f = (t - cum[j]) / (cum[j + 1] - cum[j]);
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}
function smoothClosed(pts, sigmaSamples) {
  const r = Math.ceil(sigmaSamples * 3), w = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigmaSamples * sigmaSamples)));
  const sum = w.reduce((a, b) => a + b), n = pts.length;
  return pts.map((_, i) => {
    let x = 0, z = 0;
    for (let k = -r; k <= r; k++) { const p = pts[(i + k + n) % n], f = w[k + r] / sum; x += p[0] * f; z += p[1] * f; }
    return [x, z];
  });
}
let smooth = smoothClosed(resampleClosed(fwdLine, 5), 6);
// Start the loop (s = 0) at the Sachse Meet junction.
let startIndex = 0, bestStart = Infinity;
smooth.forEach((p, i) => { const d = Math.hypot(p[0] - MEET_JUNCTION[0], p[1] - MEET_JUNCTION[1]); if (d < bestStart) { bestStart = d; startIndex = i; } });
smooth = [...smooth.slice(startIndex), ...smooth.slice(0, startIndex)];
const stored = resampleClosed([...smooth, smooth[0]], 20);
const encoded = encodePoints(stored);
const frame = createFrame(buildSamples(decodePoints(encoded)));
const L = frame.length;
let minRadius = Infinity, maxDev = 0;
for (let i = 0; i < frame.count; i++) minRadius = Math.min(minRadius, 1 / Math.max(1e-9, Math.abs(frame.samples.k[i])));
for (let i = 0; i < fwdLine.length; i += 2) maxDev = Math.max(maxDev, frame.project(fwdLine[i][0], fwdLine[i][1]).dist);
console.log(`loop ${(L / 1000).toFixed(2)} km, min radius ${minRadius.toFixed(0)} m, max deviation from OSM ${maxDev.toFixed(1)} m`);

// --- Spatial helpers on raw polylines. ---
function polyIndex(line) {
  const cell = 200, grid = new Map();
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    for (const [x, z] of [[ax, az], [bx, bz], [(ax + bx) / 2, (az + bz) / 2]]) {
      const key = Math.floor(x / cell) + ',' + Math.floor(z / cell);
      if (!grid.has(key)) grid.set(key, new Set()); grid.get(key).add(i);
    }
  }
  return (x, z) => {
    let best = Infinity;
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
      const set = grid.get((cx + i) + ',' + (cz + j)); if (!set) continue;
      for (const n of set) {
        const [ax, az] = line[n], bx = line[n + 1][0] - ax, bz = line[n + 1][1] - az;
        const t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1)));
        best = Math.min(best, Math.hypot(x - ax - bx * t, z - az - bz * t));
      }
    }
    return best;
  };
}
const distFwd = polyIndex(fwdLine), distRev = polyIndex(revLine);
const key = p => p.lat.toFixed(7) + ',' + p.lon.toFixed(7);
const linksByStart = new Map(), linksByEnd = new Map();
for (const w of links.elements) {
  const a = key(w.geometry[0]), b = key(w.geometry.at(-1));
  if (!linksByStart.has(a)) linksByStart.set(a, []); linksByStart.get(a).push(w);
  if (!linksByEnd.has(b)) linksByEnd.set(b, []); linksByEnd.get(b).push(w);
}
// Follow a ramp (and its successors) for `reach` metres; a route continuation stays on the route.
function chainPoint(link, reach = 260) {
  let travelled = 0, w = link, guard = 0, last = w.geometry[0];
  while (w && guard++ < 8) {
    for (const p of w.geometry) {
      const [ax, az] = toXZ(last.lon, last.lat), [bx, bz] = toXZ(p.lon, p.lat);
      travelled += Math.hypot(bx - ax, bz - az); last = p;
      if (travelled >= reach) return toXZ(p.lon, p.lat);
    }
    w = (linksByStart.get(key(w.geometry.at(-1))) || [])[0];
  }
  return toXZ(last.lon, last.lat);
}
const onRoute = (w, dist) => dist(...chainPoint(w)) < 15;

// --- Route names, signed directions, speed limits, places. ---
function routeSegments(route) {
  const segs = [];
  for (const leg of route.routes[0].legs) for (const step of leg.steps) {
    const ref = (step.ref || '').split(';')[0].trim();
    if (!ref || step.distance < 200) continue;
    const [lon, lat] = step.maneuver.location, s = frame.project(...toXZ(lon, lat)).s;
    segs.push({ s, ref, name: step.name || '' });
  }
  return segs;
}
const shortRef = ref => ref.replace(/^I (\d+)/, 'I-$1').replace(/^TX /, 'SH ');
const rawSegs = routeSegments(forward).sort((a, b) => a.s - b.s);
const segments = [];
for (const seg of rawSegs) if (!segments.length || segments.at(-1).ref !== seg.ref) segments.push({ ...seg });
segments[0].s = 0;
// Split long PGBT/I-635 segments where the signed cardinal direction changes.
const localCardinal = s => { const a = frame.at(s - 2500), b = frame.at(s + 2500); return cardinal(b.x - a.x, b.z - a.z); };
function cardinal(dx, dz) { return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'EAST' : 'WEST') : (dz > 0 ? 'SOUTH' : 'NORTH'); }
const flip = { EAST: 'WEST', WEST: 'EAST', NORTH: 'SOUTH', SOUTH: 'NORTH' };
const split = [];
segments.forEach((seg, i) => {
  const end = i + 1 < segments.length ? segments[i + 1].s : L;
  const a = frame.at(seg.s), b = frame.at(end - 1);
  if (/^I (20|30)$/.test(seg.ref)) { split.push({ ...seg, card: b.x > a.x ? 'EAST' : 'WEST' }); return; }
  let current = null;
  for (let s = seg.s; s < end; s += 500) {
    const c = localCardinal(s);
    if (!current || (c !== current.card && end - s > 4000 && s - current.s > 4000)) { current = { ...seg, s, card: c }; split.push(current); }
  }
});
// Signs keep one cardinal per long stretch: absorb short wiggles (< 8 km).
for (let pass = 0; pass < 4; pass++) for (let i = split.length - 1; i > 0; i--) {
  const end = i + 1 < split.length ? split[i + 1].s : L;
  if (split[i].ref === split[i - 1].ref && (end - split[i].s < 8000 || split[i].card === split[i - 1].card)) split.splice(i, 1);
}
const roadNames = split.map(seg => {
  const dir0 = seg.card;
  const fullName = { PGBT: 'President George Bush Tpke', 'I 20': 'LBJ Freeway', 'I 635': 'LBJ Freeway', 'I 30': 'I-30 / US 67' }[seg.ref] || seg.name;
  return { s: Math.round(seg.s), ref: shortRef(seg.ref), name: fullName, dir: [dir0, flip[dir0]] };
});
// I-635 east of Dallas is signed north/south; PGBT/SH 161 west side is signed north/south.
console.log('segments', roadNames.map(r => `${r.ref} ${r.dir[0]} @${(r.s / 1000).toFixed(1)}`).join(' | '));
const speedMarks = [];
for (let s = 0; s < L; s += 250) {
  const p = frame.at(s);
  let best = null, bd = 12;
  for (const w of loopways.elements) {
    const g = w.geometry;
    for (let i = 0; i < g.length - 1; i += 1) {
      const [ax, az] = toXZ(g[i].lon, g[i].lat); if (Math.abs(ax - p.x) > 400 || Math.abs(az - p.z) > 400) continue;
      const [bx, bz] = toXZ(g[i + 1].lon, g[i + 1].lat), vx = bx - ax, vz = bz - az;
      const t = Math.max(0, Math.min(1, ((p.x - ax) * vx + (p.z - az) * vz) / (vx * vx + vz * vz || 1)));
      const d = Math.hypot(p.x - ax - vx * t, p.z - az - vz * t);
      if (d < bd && (vx * p.tx + vz * p.tz) > 0) { bd = d; best = w; }
    }
  }
  const mph = best && parseInt(best.tags.maxspeed || '', 10);
  if (mph && (!speedMarks.length || speedMarks.at(-1).mph !== mph)) speedMarks.push({ s, mph });
}
if (!speedMarks.length || speedMarks[0].s !== 0) speedMarks.unshift({ s: 0, mph: 70 });
const towns = places.elements.map(e => ({ name: e.tags.name.replace('De Soto', 'DeSoto'), xz: toXZ(e.lon, e.lat) }));
towns.push({ name: 'Hutchins', xz: toXZ(-96.7097, 32.6493) });
// Garland's centre is far inside the loop; its city limits reach PGBT around
// Firewheel and Lake Ray Hubbard, so anchor it where the freeway passes.
towns.push({ name: 'Garland', xz: toXZ(-96.637, 32.958) }, { name: 'Garland', xz: toXZ(-96.585, 32.917) });
const placeMarks = [];
for (let s = 0; s < L; s += 500) {
  const p = frame.at(s); let name = '', bd = Infinity;
  for (const t of towns) { const d = Math.hypot(t.xz[0] - p.x, t.xz[1] - p.z); if (d < bd) { bd = d; name = t.name; } }
  if (!placeMarks.length || placeMarks.at(-1).name !== name) placeMarks.push({ s, name });
}

// --- Crossing streets and freeways. ---
const corridorRefs = new Set(['PGBT', 'I 20', 'I 635', 'I 30', 'TX 161', 'SH 161']);
const crossingList = [];
for (const w of crossings.elements) {
  const tags = w.tags, name = (tags.name || '').trim(), ref = (tags.ref || '').split(';')[0].trim();
  if (/Service Road|Frontage|George Bush Turnpike|TEXpress/i.test(name)) continue;
  const ownRef = tags.highway === 'motorway' && [...corridorRefs].find(r => (tags.ref || '').split(';').some(x => x.trim() === r));
  let prev = null;
  for (const node of w.geometry) {
    const [x, z] = toXZ(node.lon, node.lat);
    if (Math.min(Math.abs(x), 1e9) > 1e6) continue;
    const p = frame.project(x, z, prev ? prev.s : null, 400);
    const cur = { x, z, s: p.s, d: p.d, near: p.dist < 400 };
    if (prev && prev.near && cur.near && Math.sign(prev.d) !== Math.sign(cur.d) && Math.abs(frame.delta(cur.s, prev.s)) < 150) {
      const f = prev.d / (prev.d - cur.d), s = frame.wrap(prev.s + frame.delta(cur.s, prev.s) * f);
      const t = frame.at(s), vx = cur.x - prev.x, vz = cur.z - prev.z, len = Math.hypot(vx, vz) || 1;
      const sin = (t.tx * vz - t.tz * vx) / len, cos = (t.tx * vx + t.tz * vz) / len;
      const localRefs = segments.filter(g => Math.abs(frame.delta(s, g.s)) < 2500 || g === [...segments].reverse().find(h => h.s <= s)).map(g => g.ref);
      if (ownRef && (localRefs.includes(ownRef) || (ownRef === 'TX 161' && localRefs.includes('PGBT')))) { prev = cur; continue; }
      if (Math.abs(sin) > .42) crossingList.push({ s, angle: Math.atan2(sin, cos), name: name || shortRef(ref), ref: shortRef(ref), cls: tags.highway, over: tags.bridge === 'yes' || Number(tags.layer) > 0 });
    }
    prev = cur;
  }
}
crossingList.sort((a, b) => a.s - b.s);
const rank = { motorway: 5, trunk: 4, primary: 3, secondary: 2, tertiary: 1 };
const crossingsOut = [];
for (const c of crossingList) {
  if (!c.name) continue;
  const last = crossingsOut.at(-1);
  const gap = frame.delta(c.s, last ? last.s : -1e9);
  if (last && (gap < 35 || (last.name === c.name && gap < (rank[c.cls] >= 4 ? 260 : 90)))) {
    if (rank[c.cls] > rank[last.cls]) Object.assign(last, { name: c.name, cls: c.cls, ref: c.ref });
    last.s = last.s; continue;
  }
  crossingsOut.push({ ...c });
}
const freewayCrossings = crossingsOut.filter(c => rank[c.cls] >= 4).map(c => c.name + '@' + (c.s / 1000).toFixed(1));
console.log(`crossings ${crossingsOut.length}; freeways: ${freewayCrossings.join(', ')}`);

// --- Exits and entrances for each direction. ---
function destinationsFor(link, depth = 0, seen = new Set()) {
  if (!link || seen.has(link.id) || depth > 3) return [];
  seen.add(link.id);
  const t = link.tags, out = [];
  const add = v => { if (v) for (const part of String(v).split(';')) { const p = part.trim(); if (p && !out.includes(p)) out.push(p); } };
  add(t['destination:ref']); add(t['destination:street']); add(t.destination);
  if (!out.length) { add((t['destination:ref:lanes'] || '').replace(/\|/g, ';')); add((t['destination:lanes'] || '').replace(/\|/g, ';')); }
  if (!out.length) for (const next of linksByStart.get(key(link.geometry.at(-1))) || []) for (const d of destinationsFor(next, depth + 1, seen)) if (!out.includes(d)) out.push(d);
  return out;
}
const tidy = s => s.replace(/^I (\d+\w?)/, 'I-$1').replace(/^US (\d+)/, 'US $1').replace(/^TX (\d+)/, 'SH $1').replace(/\bRoad\b/g, 'Rd').replace(/\bAvenue\b/g, 'Ave').replace(/\bBoulevard\b/g, 'Blvd').replace(/\bParkway\b/g, 'Pkwy').replace(/\bDrive\b/g, 'Dr').replace(/\bStreet\b/g, 'St').replace(/\bLane\b/g, 'Ln').replace(/\bFreeway\b/g, 'Fwy').replace(/\bExpressway\b/g, 'Expy').replace(/\bNorth\b/g, 'N').replace(/\bSouth\b/g, 'S').replace(/\bEast\b/g, 'E').replace(/\bWest\b/g, 'W');
function rampsFor(dir, dist) {
  const exits = [], entrances = [];
  for (const j of junctions.elements) {
    const [x, z] = toXZ(j.lon, j.lat);
    if (dist(x, z) > 10) continue;
    const outgoing = (linksByStart.get(key(j)) || []).filter(w => !onRoute(w, dist));
    if (!outgoing.length) continue;
    const s = frame.project(x, z).s;
    let dest = [];
    for (const w of outgoing) for (const d of destinationsFor(w)) if (!dest.includes(d)) dest.push(d);
    if (j.tags.exit_to) dest.unshift(...j.tags.exit_to.split(';'));
    dest = [...new Set(dest.map(tidy))];
    const shields = dest.filter(d => /^(I-|US |SH |Loop |Spur |FM |PGBT|DNT|Dallas North Tollway)/.test(d));
    const streets = dest.filter(d => !shields.includes(d));
    const ahead = crossingsOut.filter(c => { const ds = dir ? frame.delta(s, c.s) : frame.delta(c.s, s); return ds > 0 && ds < 1300; }).sort((a, b) => Math.abs(frame.delta(a.s, s)) - Math.abs(frame.delta(b.s, s)))[0];
    if (!streets.length && !shields.length && ahead) streets.push(tidy(ahead.name));
    if (!streets.length && !shields.length) continue;
    const freeway = outgoing.some(w => /^(I |US |SH |TX )/.test(w.tags['destination:ref'] || '')) && !streets.length;
    exits.push({ dir, s: Math.round(s), num: j.tags.ref || '', shields: shields.slice(0, 2), streets: streets.slice(0, 2), freeway });
  }
  for (const [k, ws] of linksByEnd) {
    const [lat, lon] = k.split(',').map(Number), [x, z] = toXZ(lon, lat);
    if (dist(x, z) > 8) continue;
    // A link chain that ends on the carriageway and starts off it is an entrance ramp.
    const startOff = ws.some(w => {
      let link = w;
      for (let hop = 0; hop < 4 && link; hop++) {
        if (link.geometry.some(p => dist(...toXZ(p.lon, p.lat)) > 25)) return true;
        link = (linksByEnd.get(key(link.geometry[0])) || [])[0];
      }
      return false;
    });
    if (startOff) entrances.push({ dir, s: Math.round(frame.project(x, z).s) });
  }
  const order = (a, b) => dir ? b.s - a.s : a.s - b.s;
  exits.sort(order); entrances.sort(order);
  const dedupe = list => list.filter((e, i) => !list.slice(0, i).some(o => Math.abs(frame.delta(o.s, e.s)) < 250));
  return { exits: dedupe(exits), entrances: dedupe(entrances) };
}
const fwdRamps = rampsFor(0, distFwd), revRamps = rampsFor(1, distRev);
// Keep the Sachse Meet interchange clear of real ramps.
const clear = e => { const d = frame.delta(e.s, 0); return e.dir === 1 || d < -1500 || d > 1300; };
const exitsOut = [...fwdRamps.exits, ...revRamps.exits].filter(clear);
const entrancesOut = [...fwdRamps.entrances, ...revRamps.entrances].filter(clear);
console.log(`exits dir0 ${fwdRamps.exits.length} dir1 ${revRamps.exits.length}; entrances ${fwdRamps.entrances.length}/${revRamps.entrances.length}`);

const data = {
  attribution: 'Road geometry, exits and street names (c) OpenStreetMap contributors, ODbL. Routing via OSRM.',
  origin: { lat: LAT0, lon: LON0 },
  points: encoded,
  roads: roadNames,
  speed: speedMarks,
  places: placeMarks,
  exits: exitsOut.map(e => [e.dir, e.s, e.num, e.shields.join(';'), e.streets.join(';'), e.freeway ? 1 : 0]),
  entrances: entrancesOut.map(e => [e.dir, e.s]),
  crossings: crossingsOut.map(c => [Math.round(c.s), +c.angle.toFixed(3), c.name, rank[c.cls], c.over ? 1 : 0])
};
const out = `// Generated by tools/build-map.mjs. Do not edit by hand.\n// ${data.attribution}\nexport const MAP = ${JSON.stringify(data)};\n`;
fs.writeFileSync(path.join(root, 'public', 'map-data.js'), out);
console.log(`wrote public/map-data.js (${(out.length / 1024).toFixed(0)} KB)`);
