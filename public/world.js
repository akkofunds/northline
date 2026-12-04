// Streaming world renderer. The 150 km loop is cut into 250 m chunks along s;
// only chunks near the player are built (one or two per frame) and everything
// past the fog is dropped. Each chunk is a handful of merged meshes in local
// coordinates, positioned relative to a floating origin every frame.
import * as THREE from './assets/three.module.js';
import { Builder } from './geo-builder.js';
import { frame, XS, LOOP_LENGTH, wrap, loopDelta, rampsNear, rampU, crossings } from './road.js';
import { bridgeColumns, DECK } from './collide.js';
import { LOT, CONNECTOR, ROAD_HALF, PARKED, POLES, STALL_ROWS, MEET_FRAME, meetToWorld, worldToMeet } from './meet.js';
import { layoutSign, packSigns } from './signs.js';
import { CHUNK, signPlan, crossingSpec } from './sign-plan.js';
import { fleetMesh, vehicleColor } from './traffic-render.js';

export { CHUNK };
export const CHUNK_COUNT = Math.ceil(LOOP_LENGTH / CHUNK);
const STEP = 8, STREET_LEN = 650;
const C = {
  lane: '#575b5f', shoulderIn: '#616365', shoulder: '#626466', frontage: '#5c5f62', ramp: '#5a5d61', street: '#5e6164', parking: '#717375', lot: '#4a4d51', apron: '#8c8b86',
  white: '#ecece4', yellow: '#e4b42a',
  barrier: '#bdb9ad', curb: '#c4c0b5', deck: '#a29f96', mse: '#c8bea8', column: '#b3afa4', pole: '#8f9497', steel: '#7c8488', signBack: '#5f666b',
  trunk: '#5a4a3b', wall: '#c4b79f',
};
const TREE_GREENS = ['#4c6a32', '#5a7637', '#43602e', '#667c3c', '#3e5a2d', '#58703a', '#4f6331'];
const HOUSE_WALLS = ['#c9b79c', '#b5a48a', '#d8cfc0', '#9a6e5a', '#c4b5a0', '#a77c63', '#e0d6c4', '#b9aa95'];
const ROOFS = ['#4a4440', '#5a524b', '#3e3a37', '#6b5d52', '#545a5e'];
const GLASS = ['#41586a', '#3b4d5c', '#56687a', '#6b5f50', '#2f4250', '#4c6170'];
const WAREHOUSE = ['#d6d2c8', '#c9c3b5', '#bdbab1', '#ddd9cf', '#cfc6b4'];
const BOARDS = [
  ['BIG TEX BBQ', 'BRISKET · RIBS · NEXT EXIT', '#7a1d12', '#fff3dd'], ['PRAIRIE INN', 'FREE BREAKFAST · POOL', '#173a6b', '#ffffff'],
  ['NORTHLINE FUEL', 'DIESEL · SNACKS · 24 HRS', '#c2261b', '#ffffff'], ['TACO RANCHO', 'OPEN LATE', '#f0b323', '#2a1500'],
  ['MAVERICK TIRE', 'ALIGNMENT · BRAKES', '#111111', '#f5c518'], ['STARLITE MOTEL', 'VACANCY', '#0d4d4a', '#ffe680'],
  ['GOLDEN SPUR DINER', 'BREAKFAST ALL DAY', '#5b2c06', '#ffd27a'], ['BLUEBONNET STORAGE', 'CLIMATE CONTROLLED', '#2c3f8f', '#ffffff'],
  ['LUCKY 7 CAR WASH', 'EXPRESS · DETAIL', '#00838f', '#ffffff'], ['TWIN STAR CINEMA', 'NOW SHOWING', '#2b0d3d', '#ffd84d'],
  ['PECOS COFFEE', 'DRIVE-THRU', '#3e2a1f', '#f3e2c7'], ['RED OAK FURNITURE', 'SALE THIS WEEKEND', '#8e1b1b', '#ffffff'],
];
const P = {}, Q = {};
const smooth = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
function rng(seed) { seed = seed >>> 0 || 1; return () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }; }
function hash(a, b = 0) { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; }
const pick = (list, r) => list[Math.floor(r * list.length) % list.length];

// ---------- Shared static data ----------
const SPECS = crossings.map(c => crossingSpec(c));
const COLUMNS = new Map(SPECS.map(sp => [sp, bridgeColumns(sp)]));
// Curb gaps where at-grade streets or the meet connector meet the frontage road.
const CURB_GAPS = [[], []];
for (const sp of SPECS) {
  if (sp.bridge) continue;
  const ca = Math.abs(Math.cos(sp.c.angle)), sa = Math.sin(sp.c.angle);
  frame.at(sp.c.s, Q);
  for (const side of [1, -1]) {
    const lam = side * (XS.frontOuter + sp.width / 2 * ca) / sa;
    let lo = Infinity, hi = -Infinity;
    for (const off of [-1, 1]) {
      const x = sp.x + sp.qx * lam - sp.qz * off * sp.width / 2, z = sp.z + sp.qz * lam + sp.qx * off * sp.width / 2;
      const ds = (x - sp.x) * Q.tx + (z - sp.z) * Q.tz; // along-road offset of the street corner
      lo = Math.min(lo, ds); hi = Math.max(hi, ds);
    }
    CURB_GAPS[side > 0 ? 0 : 1].push({ s: sp.c.s + (lo + hi) / 2, half: (hi - lo) / 2 + 2 });
  }
}
{ // meet connector reaches the westbound frontage road near s = 0
  const near = CONNECTOR.filter(p => p.b < XS.curb + 8);
  const lo = Math.min(...near.map(p => p.a)) - ROAD_HALF - 3, hi = Math.max(...near.map(p => p.a)) + ROAD_HALF + 3;
  CURB_GAPS[0].push({ s: (lo + hi) / 2, half: (hi - lo) / 2 });
}
const inGap = (side, s) => CURB_GAPS[side].some(g => Math.abs(loopDelta(s, g.s)) < g.half);

// ---------- Textures & materials ----------
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function noiseTexture(size, base, spread, alpha, seed, extra) {
  const c = canvas(size, size), g = c.getContext('2d'), r = rng(seed);
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  for (let i = 0; i < size * size * .6; i++) { const v = 128 + (r() - .5) * spread; g.fillStyle = `rgba(${v},${v},${v},${alpha})`; g.fillRect(r() * size, r() * size, 1 + r() * 1.5, 1 + r() * 1.5); }
  if (extra) extra(g, r, size);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function windowTexture() {
  // One cell = 4 m x 3.6 m storey: wall margin, one window. Corner texel = wall.
  const c = canvas(64, 64), g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  const grad = g.createLinearGradient(0, 14, 0, 50); grad.addColorStop(0, '#5d6d7a'); grad.addColorStop(.5, '#3a4752'); grad.addColorStop(1, '#2b343c');
  g.fillStyle = grad; g.fillRect(9, 14, 46, 36);
  g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(9, 14, 46, 4);
  g.fillStyle = '#d9d9d9'; g.fillRect(31, 14, 2, 36);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
export function worldMaterials() {
  const asphalt = noiseTexture(256, '#c9c9c9', 120, .22, 7, (g, r, n) => {
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(40,40,40,${.04 + r() * .05})`; g.beginPath(); g.ellipse(r() * n, r() * n, 8 + r() * 30, 4 + r() * 12, r() * 3, 0, 7); g.fill(); }
  });
  return {
    asphalt: new THREE.MeshLambertMaterial({ map: asphalt, vertexColors: true }),
    marking: new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    props: new THREE.MeshLambertMaterial({ vertexColors: true }),
    building: new THREE.MeshLambertMaterial({ map: windowTexture(), vertexColors: true }),
  };
}

// ---------- Chunk building helpers ----------
function upQuad(b, A, B, Cc, D, ua, ub, uc, ud) {
  const ny = (B[2] - A[2]) * (Cc[0] - A[0]) - (B[0] - A[0]) * (Cc[2] - A[2]);
  if (ny >= 0) b.quad(A, B, Cc, D, ua, ub, uc, ud); else b.quad(A, D, Cc, B, ua, ud, uc, ub);
}
// Vertical quad between two points with bottom/top heights, facing `fx,fz`.
function wallQuad(b, x0, z0, x1, z1, yb0, yt0, yb1, yt1, fx, fz) {
  const A = [x0, yb0, z0], B = [x1, yb1, z1], Cc = [x1, yt1, z1], D = [x0, yt0, z0];
  // (A, B, C, D) faces the left normal (-dz, dx) of the edge 0 -> 1.
  if (-(z1 - z0) * fx + (x1 - x0) * fz >= 0) b.quad(A, B, Cc, D); else b.quad(B, A, D, Cc);
}

class ChunkBuilder {
  constructor(index, detail) {
    this.index = index; this.detail = detail;
    this.s0 = index * CHUNK; this.s1 = Math.min(LOOP_LENGTH, this.s0 + CHUNK);
    const mid = frame.at((this.s0 + this.s1) / 2, {});
    this.ox = mid.x; this.oz = mid.z;
    this.road = new Builder(true, true); this.mark = new Builder(true, false); this.props = new Builder(true, false); this.bld = new Builder(true, true);
    this.signs = []; this.rnd = rng(index * 7919 + 101);
    this.n = Math.max(2, Math.ceil((this.s1 - this.s0) / STEP) + 1);
    this.S = []; this.path = [];
    for (let k = 0; k < this.n; k++) {
      const s = this.s0 + (this.s1 - this.s0) * k / (this.n - 1);
      frame.at(s, P); this.S.push(s); this.path.push({ x: P.x - this.ox, z: P.z - this.oz, nx: P.nx, nz: P.nz, k: P.k });
    }
    this.near = SPECS.filter(sp => Math.abs(loopDelta(sp.c.s, (this.s0 + this.s1) / 2)) < 1100);
  }
  at(k, d, y) { const p = this.path[k]; return [p.x + p.nx * d, y, p.z + p.nz * d]; }
  W(s, d, y = 0) { frame.at(s, P); return [P.x + P.nx * d - this.ox, y, P.z + P.nz * d - this.oz]; }

  // Band between lateral offsets eA(k)..eB(k) on one side (dir 0: d > 0).
  band(dir, eA, eB, color, builder = this.road, y = 0, uv = true) {
    builder.color(color);
    const sg = dir ? -1 : 1, S = this.S, s0 = this.s0;
    for (let k = 0; k < this.n - 1; k++) {
      const a0 = eA(k), b0 = eB(k), a1 = eA(k + 1), b1 = eB(k + 1);
      if (Number.isNaN(a0 + b0 + a1 + b1) || !(b0 - a0 > .03 || b1 - a1 > .03)) continue;
      let l0, r0, l1, r1;
      if (sg > 0) { l0 = a0; r0 = b0; l1 = a1; r1 = b1; } else { l0 = -b0; r0 = -a0; l1 = -b1; r1 = -a1; }
      const t = uv ? (kk, d) => [d / 5, (S[kk] - s0) / 5] : () => null;
      builder.quad(this.at(k, l0, y), this.at(k, r0, y), this.at(k + 1, r1, y), this.at(k + 1, l1, y), t(k, l0), t(k, r0), t(k + 1, r1), t(k + 1, l1));
    }
  }
  dashes(d, w, period, len, color, cond) {
    this.mark.color(color);
    for (let a = Math.ceil(this.s0 / period) * period; a < this.s1; a += period) {
      if (cond && !cond(a)) continue;
      const b = Math.min(a + len, this.s1);
      this.mark.quad(this.W(a, d - w / 2), this.W(a, d + w / 2), this.W(b, d + w / 2), this.W(b, d - w / 2));
    }
  }
  // Ground-hugging rectangle on one side between s-range and e-range.
  sideRect(dir, sa, sb, e0, e1, color, builder = this.road, y = .02) {
    const sg = dir ? -1 : 1, n = Math.max(1, Math.ceil((sb - sa) / 16));
    builder.color(color);
    for (let j = 0; j < n; j++) {
      const a = sa + (sb - sa) * j / n, b = sa + (sb - sa) * (j + 1) / n;
      const lo = sg > 0 ? e0 : -e1, hi = sg > 0 ? e1 : -e0;
      builder.quad(this.W(a, lo, y), this.W(a, hi, y), this.W(b, hi, y), this.W(b, lo, y), [lo / 5, a / 5 % 1000], [hi / 5, a / 5 % 1000], [hi / 5, b / 5 % 1000], [lo / 5, b / 5 % 1000]);
    }
  }
}

// ---------- Freeway corridor ----------
const JERSEY = [[.35, 0], [.33, .08], [.16, .33], [.09, .84], [-.09, .84], [-.16, .33], [-.33, .08], [-.35, 0]];
function corridor(B) {
  const { n, S } = B;
  B.props.color(C.barrier); B.props.extrude(B.path, JERSEY);
  for (const dir of [0, 1]) {
    const sg = dir ? -1 : 1;
    const rs = new Set();
    for (const s of [B.s0, (B.s0 + B.s1) / 2, B.s1]) for (const r of rampsNear(s)) if (r.dir === dir) rs.add(r);
    const aux = new Float32Array(n);
    for (let k = 0; k < n; k++) { let w = 0; for (const r of rs) { const u = rampU(r, S[k]); if (u >= r.u0 && u <= r.u1) w = Math.max(w, r.aux(u)); } aux[k] = w; }
    B.band(dir, () => XS.barrier, () => XS.inner, C.shoulderIn);
    B.band(dir, () => XS.inner, () => XS.mainEdge, C.lane);
    B.band(dir, () => XS.mainEdge, k => XS.mainEdge + aux[k], C.lane);
    B.band(dir, k => XS.mainEdge + aux[k], k => XS.mainEdge + aux[k] + 3, C.shoulder);
    B.band(dir, () => XS.frontInner, () => XS.frontOuter, C.frontage);
    // Ramps where they run separately from the main carriageway.
    for (const r of rs) {
      const edge = new Float32Array(n * 2).fill(NaN);
      for (let k = 0; k < n; k++) {
        const u = rampU(r, S[k]);
        if (u < r.u0 || u > r.u1 || (r.kind === 'exit' ? u < r.gore + 20 : u > r.gore - 120)) continue;
        const c = r.center(u); if (c === null) continue;
        const inner = Math.max(c - 2.75, XS.shoulder), outer = Math.min(c + 2.75, XS.frontInner);
        if (outer - inner < .05) continue;
        edge[2 * k] = inner; edge[2 * k + 1] = outer;
      }
      B.band(dir, k => edge[2 * k], k => edge[2 * k + 1], C.ramp);
      B.band(dir, k => edge[2 * k] > XS.shoulder + .9 ? edge[2 * k] + .15 : NaN, k => edge[2 * k] + .3, C.yellow, B.mark, 0, false);
      B.band(dir, k => edge[2 * k + 1] < XS.frontInner - .3 ? edge[2 * k + 1] - .3 : NaN, k => edge[2 * k + 1] - .15, C.white, B.mark, 0, false);
    }
    // Markings.
    B.band(dir, () => XS.inner - .2, () => XS.inner - .05, C.yellow, B.mark, 0, false);
    B.band(dir, k => XS.mainEdge + aux[k] + .03, k => XS.mainEdge + aux[k] + .18, C.white, B.mark, 0, false);
    for (let j = 1; j < 4; j++) B.dashes(sg * (XS.inner + j * XS.lane), .15, 12.2, 3.05, C.white);
    const auxAt = s => aux[Math.max(0, Math.min(n - 1, Math.round((s - B.s0) / (B.s1 - B.s0) * (n - 1))))];
    B.dashes(sg * XS.mainEdge, .22, 3.66, .92, C.white, s => auxAt(s) > 1.2);
    B.band(dir, () => XS.frontInner + .1, () => XS.frontInner + .25, C.yellow, B.mark, 0, false);
    B.dashes(sg * (XS.frontInner + XS.frontLane), .15, 12.2, 3.05, C.white);
    B.band(dir, () => XS.frontOuter - .3, () => XS.frontOuter - .15, C.white, B.mark, 0, false);
    // Curb and sidewalk, broken where streets join.
    const prof = dir ? [[-XS.frontOuter, 0], [-XS.frontOuter, .15], [-XS.frontOuter - 2.6, .15], [-XS.frontOuter - 2.6, 0]] : [[XS.frontOuter + 2.6, 0], [XS.frontOuter + 2.6, .15], [XS.frontOuter, .15], [XS.frontOuter, 0]];
    B.props.color(C.curb);
    let run = [];
    for (let k = 0; k < n; k++) {
      const open = inGap(dir, S[k]);
      if (!open) run.push(B.path[k]);
      if ((open || k === n - 1) && run.length > 1) { B.props.extrude(run, prof); }
      if (open) run = [];
    }
  }
  // Median light poles (skipped under bridges).
  for (let a = Math.ceil(B.s0 / 64) * 64; a < B.s1; a += 64) {
    if (B.near.some(sp => sp.bridge && Math.abs(loopDelta(sp.c.s, a)) < sp.width / 2 / Math.abs(sp.sin) + 12)) continue;
    const p = B.W(a, 0); frame.at(a, Q);
    B.props.color(C.pole); B.props.cylinder(p[0], .84, p[2], .17, .11, 10.6, 6);
    B.props.box(p[0], 11.35, p[2], 5.4, .14, .16, Q.heading);
    for (const d of [-2.55, 2.55]) { const h = B.W(a, d); B.props.color('#d8dad5'); B.props.box(h[0], 11.25, h[2], .34, .16, .7, Q.heading); B.props.color(C.pole); }
  }
}

// ---------- Cross streets, overpasses and interchanges ----------
function crossingGeo(B, sp) {
  const ox = B.ox, oz = B.oz, qx = sp.qx, qz = sp.qz, px = -qz, pz = qx, Wd = sp.width;
  const pt = (lam, off, y, q = sp) => [sp.x + q.qx * lam - q.qz * off - ox, y, sp.z + q.qz * lam + q.qx * off - oz];
  // Road surface + markings along lam samples with heights y(lam).
  const ribbon = (lams, yAt, width, q = sp, lanes = 2) => {
    B.road.color(C.street);
    for (let j = 0; j < lams.length - 1; j++) {
      const l0 = lams[j], l1 = lams[j + 1], y0 = yAt(l0), y1 = yAt(l1);
      B.road.quad(pt(l0, -width / 2, y0, q), pt(l0, width / 2, y0, q), pt(l1, width / 2, y1, q), pt(l1, -width / 2, y1, q), [-width / 10, l0 / 5], [width / 10, l0 / 5], [width / 10, l1 / 5], [-width / 10, l1 / 5]);
      const line = (o0, o1, col) => { B.mark.color(col); B.mark.quad(pt(l0, o0, y0, q), pt(l0, o1, y0, q), pt(l1, o1, y1, q), pt(l1, o0, y1, q)); };
      if (lanes > 1) { line(-.26, -.12, C.yellow); line(.12, .26, C.yellow); }
      line(-width / 2 + .45, -width / 2 + .6, C.white); line(width / 2 - .6, width / 2 - .45, C.white);
    }
  };
  // Side walls (fascia + parapet / MSE wall) along lam samples.
  const sides = (lams, yAt, bottom, width, q = sp) => {
    const qpx = -q.qz, qpz = q.qx;
    for (let j = 0; j < lams.length - 1; j++) {
      const l0 = lams[j], l1 = lams[j + 1], y0 = yAt(l0), y1 = yAt(l1);
      if (y0 < .05 && y1 < .05) continue;
      for (const side of [-1, 1]) {
        const o = side * width / 2, oi = side * (width / 2 - .35);
        const A = pt(l0, o, 0, q), Bp = pt(l1, o, 0, q), Ai = pt(l0, oi, 0, q), Bi = pt(l1, oi, 0, q);
        B.props.color(bottom(l0) > 0 ? C.deck : C.mse);
        wallQuad(B.props, A[0], A[2], Bp[0], Bp[2], bottom(l0), y0 + .85, bottom(l1), y1 + .85, side * qpx, side * qpz);
        B.props.color(C.deck);
        wallQuad(B.props, Ai[0], Ai[2], Bi[0], Bi[2], y0, y0 + .85, y1, y1 + .85, -side * qpx, -side * qpz);
        upQuad(B.props, [A[0], y0 + .85, A[2]], [Ai[0], y0 + .85, Ai[2]], [Bi[0], y1 + .85, Bi[2]], [Bp[0], y1 + .85, Bp[2]]);
      }
    }
  };
  const underside = (l0, l1, y, width, q = sp) => {
    B.props.color(C.deck);
    const A = pt(l0, -width / 2, y, q), Bq = pt(l0, width / 2, y, q), Cq = pt(l1, width / 2, y, q), D = pt(l1, -width / 2, y, q);
    B.props.quad(A, D, Cq, Bq); // facing down
  };
  const heading = frame.at(sp.c.s, Q).heading;
  if (sp.bridge) {
    const H = DECK.top, half = sp.half, app = DECK.approach, far = half + app + STREET_LEN;
    const yAt = lam => { const a = Math.abs(lam); return a <= half ? H : a >= half + app ? 0 : H * (1 - smooth((a - half) / app)); };
    const lams = [-far];
    for (let j = 0; j <= 10; j++) lams.push(-(half + app) + app * j / 10);
    for (let j = 0; j <= 10; j++) lams.push(half + app * j / 10);
    lams.push(far);
    ribbon(lams, yAt, Wd, sp, 2);
    sides(lams, yAt, lam => Math.abs(lam) <= half ? H - DECK.depth : 0, Wd);
    underside(-half, half, H - DECK.depth, Wd);
    // Abutment faces under the deck ends.
    B.props.color(C.mse);
    for (const end of [-1, 1]) {
      const A = pt(end * half, -Wd / 2, 0), Bq = pt(end * half, Wd / 2, 0);
      wallQuad(B.props, A[0], A[2], Bq[0], Bq[2], 0, H - DECK.depth, 0, H - DECK.depth, -end * qx, -end * qz);
    }
    // Piers: caps parallel to the freeway on the columns.
    const cols = COLUMNS.get(sp);
    for (const high of [false, true]) {
      for (const d of [0, -28, 28]) {
        const group = cols.filter(c => c.d === d && c.high === high);
        if (!group.length) continue;
        const top = high ? DECK.flyTop - 1.3 : H - DECK.depth;
        const cx = group.reduce((t, c) => t + c.x, 0) / group.length, cz = group.reduce((t, c) => t + c.z, 0) / group.length;
        const span = Math.max(...group.map(c => c.along)) - Math.min(...group.map(c => c.along));
        B.props.color(C.column);
        B.props.box(cx - ox, top - .55, cz - oz, 1.5, 1.1, span + 2.6, heading);
        for (const c of group) B.props.cylinder(c.x - ox, 0, c.z - oz, c.r, c.r * .92, top - 1.1, 8);
      }
    }
    if (sp.fly) {
      const f = sp.fly, Hf = DECK.flyTop, flat = f.half + 160, end = flat + 280;
      const yF = lam => { const a = Math.abs(lam); return a <= flat ? Hf : a >= end ? 0 : Hf * (1 - smooth((a - flat) / (end - flat))); };
      const fl = [-end - 20];
      for (let j = 0; j <= 12; j++) fl.push(-end + (end - flat) * j / 12);
      for (let j = 0; j <= 12; j++) fl.push(flat + (end - flat) * j / 12);
      fl.push(end + 20);
      ribbon(fl, yF, f.width, f, 1);
      sides(fl, yF, lam => Math.max(0, yF(lam) - 1.3), f.width, f);
      underside(-flat, flat, Hf - 1.3, f.width, f);
      B.props.color(C.column);
      for (let lam = -end + 40; lam < end - 40; lam += 46) {
        const y = yF(lam) - 1.3; if (y < 3 || Math.abs(lam) < f.half + 10) continue;
        const p = pt(lam, 0, 0, f); B.props.cylinder(p[0], 0, p[2], 1.05, .95, y, 8);
      }
    }
    // Street name signs on the fascia, facing each carriageway.
    const ca = Math.cos(sp.c.angle), sa = Math.sin(sp.c.angle);
    for (const dir of [0, 1]) {
      const face = (dir === 0 ? 1 : -1) * Math.sign(sa || 1); // which side of the deck faces oncoming traffic
      const target = (dir ? -1 : 1) * 10.3;
      const lam = (target - face * Wd / 2 * ca) / sa;
      if (Math.abs(lam) > half) continue;
      const p = pt(lam, face * (Wd / 2 + .12), H - DECK.depth / 2 + .15);
      B.signs.push({ spec: { kind: 'street', text: streetName(sp.c.name) }, x: p[0], y: p[1], z: p[2], fx: face * px, fz: face * pz });
    }
  } else {
    // At-grade street meeting the frontage roads on both sides.
    const ca = Math.abs(Math.cos(sp.c.angle)), sa = Math.sin(sp.c.angle);
    frame.at(sp.c.s, Q);
    const cxl = sp.x - ox, czl = sp.z - oz;
    for (const side of [1, -1]) {
      const lam0 = side * (XS.frontOuter + Wd / 2 * ca) / sa, lam1 = lam0 + Math.sign(lam0) * STREET_LEN;
      const lams = lam0 < lam1 ? [lam0, lam1] : [lam1, lam0];
      ribbon(lams, () => 0, Wd, sp, 2);
      // Fill the skewed gap back to the frontage road edge.
      const E1 = pt(lam0, -Wd / 2, 0), E2 = pt(lam0, Wd / 2, 0);
      const foot = E => { const dd = (E[0] - cxl) * Q.nx + (E[2] - czl) * Q.nz - side * XS.frontOuter; return [E[0] - Q.nx * dd, 0, E[2] - Q.nz * dd]; };
      B.road.color(C.street);
      upQuad(B.road, foot(E1), foot(E2), E2, E1);
    }
  }
}
function streetName(name) {
  return String(name).replace(/\bParkway\b/g, 'Pkwy').replace(/\bRoad\b/g, 'Rd').replace(/\bDrive\b/g, 'Dr').replace(/\bAvenue\b/g, 'Ave').replace(/\bBoulevard\b/g, 'Blvd').replace(/\bStreet\b/g, 'St').replace(/\bLane\b/g, 'Ln').replace(/\bFreeway\b/g, 'Fwy').replace(/\bExpressway\b/g, 'Expwy').replace(/\bNorth\b/g, 'N').replace(/\bSouth\b/g, 'S').replace(/\bEast\b/g, 'E').replace(/\bWest\b/g, 'W');
}

// ---------- Signs ----------
function signStructures(B) {
  const plan = signPlan().buckets.get(B.index) || [];
  for (const pl of plan) {
    frame.at(pl.s, Q);
    const sg = pl.dir ? -1 : 1, fx = -sg * Q.tx, fz = -sg * Q.tz; // panels face oncoming traffic
    const heading = Q.heading;
    const pos = (e, y) => B.W(pl.s, sg * e, y);
    const laid = pl.panels.map(p => ({ ...p, layout: layoutSign(p.spec) }));
    if (pl.type === 'gantry') {
      // Resolve panel positions left to right; drop optional panels that collide.
      const spans = [];
      for (const p of laid) {
        const w = p.layout.w;
        let c = p.align === 'right' ? p.anchor - w / 2 : p.align === 'left' ? p.anchor + w / 2 : p.anchor;
        p.c = c; spans.push(p);
      }
      const main = spans.filter(p => !p.optional), extra = spans.filter(p => p.optional);
      for (const p of extra) { const clash = main.some(m => Math.abs(m.c - p.c) < (m.layout.w + p.layout.w) / 2 + .6); if (clash) p.skip = true; }
      B.props.color(C.steel);
      const post0 = pos(0, 0), post1 = pos(pl.postE, 0);
      B.props.box(post0[0], 4.6, post0[2], .45, 7.6, .45, heading);
      B.props.box(post1[0], 4.2, post1[2], .5, 8.4, .5, heading);
      const mid = pos(pl.postE / 2, 0);
      B.props.box(mid[0], 7.75, mid[2], pl.postE + .6, 1.0, .8, heading);
      for (const p of spans) {
        if (p.skip) continue;
        const ctr = pos(p.c, 0), y = 7.55;
        B.signs.push({ spec: p.spec, layout: p.layout, x: ctr[0] + fx * .5, y, z: ctr[2] + fz * .5, fx, fz });
      }
    } else {
      const p = laid[0], w = p.layout.w, h = p.layout.h;
      const bottom = pl.type === 'ground' ? 2.1 : pl.type === 'gore' ? 1.0 : p.spec.kind === 'mile' ? 1.0 : 1.8;
      const cE = pl.type === 'gore' ? pl.e : pl.e + w / 2;
      const ctr = pos(cE, 0);
      B.props.color(C.steel);
      const posts = w > 3 ? [-w * .3, w * .3] : [0];
      for (const o of posts) { const q = pos(cE + o, 0); B.props.box(q[0] - fx * .1, (bottom + h) / 2, q[2] - fz * .1, .14, bottom + h - .1, .14, heading); }
      B.signs.push({ spec: p.spec, layout: p.layout, x: ctr[0] + fx * .02, y: bottom + h / 2, z: ctr[2] + fz * .02, fx, fz });
    }
  }
}
// Pack the chunk's signs into one canvas texture and emit textured quads.
function signMesh(B, signs) {
  if (!signs.length) return null;
  for (const s of signs) if (!s.layout) s.layout = layoutSign(s.spec);
  const { placed, height } = packSigns(signs.map(s => s.layout), 1024, 1024);
  if (!height) return null;
  const cv = canvas(1024, Math.ceil(height / 4) * 4), g = cv.getContext('2d');
  const quads = new Builder(false, true), backs = B.props;
  signs.forEach((s, i) => {
    const r = placed[i]; if (!r) return;
    s.layout.draw(g, r.x, r.y);
    const w = s.layout.w, h = s.layout.h, Rx = s.fz, Rz = -s.fx; // viewer's right
    const bl = [s.x - Rx * w / 2, s.y - h / 2, s.z - Rz * w / 2], br = [s.x + Rx * w / 2, s.y - h / 2, s.z + Rz * w / 2];
    const tr = [br[0], s.y + h / 2, br[2]], tl = [bl[0], s.y + h / 2, bl[2]];
    const u0 = r.x / cv.width, u1 = (r.x + r.w) / cv.width, vt = 1 - r.y / cv.height, vb = 1 - (r.y + r.h) / cv.height;
    quads.quad(bl, br, tr, tl, [u0, vb], [u1, vb], [u1, vt], [u0, vt]);
    if (!s.twoSided) { backs.color(C.signBack); backs.box(s.x - s.fx * .07, s.y, s.z - s.fz * .07, w, h, .1, Math.atan2(s.fx, -s.fz)); }
  });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: .28 });
  return new THREE.Mesh(quads.geometry(), mat);
}

// ---------- Scenery ----------
const REGIONS = [ // [start km, weights]
  [0, { res: .55, com: .15, woods: .15, field: .15 }],
  [8, { office: .3, com: .25, res: .35, woods: .1 }],
  [26, { res: .4, com: .25, ind: .2, office: .1, woods: .05 }],
  [45, { office: .3, ind: .3, com: .2, res: .1, woods: .1 }],
  [60, { ind: .35, res: .3, com: .15, field: .1, woods: .1 }],
  [80, { field: .35, woods: .25, ind: .2, res: .15, com: .05 }],
  [112, { res: .45, com: .2, ind: .15, woods: .1, field: .1 }],
  [133, { res: .45, woods: .2, com: .15, field: .2 }],
];
export function zoneAt(s, side) {
  const block = Math.floor(s / 500), r = hash(block, side * 31 + 5);
  const nearX = SPECS.some(sp => sp.c.rank >= 2 && Math.abs(loopDelta(sp.c.s, s)) < 240);
  if (nearX && r < .75) return 'com';
  let w = REGIONS[0][1];
  for (const [km, weights] of REGIONS) if (s / 1000 >= km) w = weights;
  let x = hash(block, side * 31 + 9);
  for (const [k, v] of Object.entries(w)) { x -= v; if (x <= 0) return k; }
  return 'res';
}
class Placer {
  constructor(B, dir) { this.B = B; this.dir = dir; this.sg = dir ? -1 : 1; }
  // Is a footprint (centre s,e; half extents along/across) clear of roads?
  free(s, e, ha, hd, margin = 6) {
    frame.at(s, Q);
    const x = Q.x + Q.nx * this.sg * e, z = Q.z + Q.nz * this.sg * e, R = Math.hypot(ha, hd);
    for (const sp of this.B.near) {
      const rx = x - sp.x, rz = z - sp.z;
      if (Math.abs(rx * sp.qx + rz * sp.qz) < STREET_LEN + 40 && Math.abs(-rx * sp.qz + rz * sp.qx) < sp.width / 2 + margin + R) return false;
      if (sp.fly && Math.abs(rx * sp.fly.qx + rz * sp.fly.qz) < sp.fly.half + 480 && Math.abs(-rx * sp.fly.qz + rz * sp.fly.qx) < sp.fly.width / 2 + margin + R) return false;
    }
    if (Math.hypot(x - MEET_FRAME.x, z - MEET_FRAME.z) < 900) {
      const m = worldToMeet(x, z);
      if (m.a > LOT.a0 - 60 - R && m.a < 80 + R && m.b > 30 && m.b < LOT.b1 + 70 + R) return false;
    }
    if (Math.abs(Q.k) * (e + hd) > .03) { // tight curve: check corners
      const fx = Q.tx, fz = Q.tz, nx = Q.nx * this.sg, nz = Q.nz * this.sg;
      for (const [a, b] of [[-ha, -hd], [ha, -hd], [-ha, hd], [ha, hd]]) {
        const cx = x + fx * a + nx * b, cz = z + fz * a + nz * b;
        frame.project(cx, cz, s, 400, P);
        if (this.sg * P.d < XS.curb + 3) return false;
      }
    }
    return true;
  }
  world(s, e) { return this.B.W(s, this.sg * e); }
  heading(s) { frame.at(s, Q); return Q.heading; }
}
function tree(B, x, z, r, scale = 1) {
  const h = (6 + r() * 5) * scale;
  B.props.color(C.trunk); B.props.cylinder(x, 0, z, .22 * scale, .16 * scale, h * .45, 5);
  B.props.color(pick(TREE_GREENS, r())); B.props.blob(x, h * .64, z, h * (.36 + r() * .14), h * (.28 + r() * .08), h * (.36 + r() * .14), r() * 6);
}
function scenery(B) {
  const det = B.detail, r = B.rnd;
  for (const dir of [0, 1]) {
    const pl = new Placer(B, dir);
    for (let half = 0; half < 2; half++) {
      const sa = B.s0 + (B.s1 - B.s0) * half / 2, sb = B.s0 + (B.s1 - B.s0) * (half + 1) / 2, len = sb - sa;
      const zone = zoneAt((sa + sb) / 2, dir);
      const house = (s, e, flip) => {
        const ha = 5.5 + r() * 1.2, hd = 6 + r() * 1.2;
        if (!pl.free(s, e, ha, hd, 4)) return;
        const p = pl.world(s, e), hdg = pl.heading(s), two = r() < .3, h = two ? 5.8 : 3.2;
        B.bld.color(pick(HOUSE_WALLS, r())); B.bld.box(p[0], h / 2, p[2], hd * 2, h, ha * 2, hdg, [1 / 4, 1 / (two ? 2.9 : 3.2)]);
        B.bld.color(pick(ROOFS, r())); B.bld.roof(p[0], h, p[2], hd * 2 + .6, 2.1, ha * 2 + .6, hdg);
        if (r() < .7 * det) { const t = pl.world(s + (r() - .5) * 8, e + (flip ? -1 : 1) * (hd + 3)); tree(B, t[0], t[2], r); }
      };
      if (zone === 'res') {
        const wall = hash(Math.floor(sa / 500), dir + 77) < .7;
        if (wall && pl.free((sa + sb) / 2, 49, len / 2, 1, 0)) {
          const run = []; for (let k = 0; k <= 8; k++) { frame.at(sa + len * k / 8, Q); run.push({ x: Q.x - B.ox, z: Q.z - B.oz, nx: Q.nx, nz: Q.nz }); }
          const e0 = XS.curb + 2.4, e1 = e0 + .3;
          B.props.color(C.wall);
          B.props.extrude(run, dir ? [[-e0, 0], [-e0, 4.4], [-e1, 4.4], [-e1, 0]] : [[e1, 0], [e1, 4.4], [e0, 4.4], [e0, 0]]);
        }
        const rows = det < .5 ? [64, 80] : [64, 80, 108, 124, 152];
        for (const e of rows) for (let s = sa + 9; s < sb - 6; s += 16 + r() * 3) house(s, e, e === 80 || e === 124);
        if (det >= .5) for (const e0 of [94, 138]) if (pl.free((sa + sb) / 2, e0, len / 2, 4, 0)) B.sideRect(dir, sa, sb, e0 - 3.5, e0 + 3.5, C.street);
      } else if (zone === 'com') {
        const kind = Math.floor(hash(Math.floor(sa / 125), dir + 3) * 4);
        const front = 50, s = (sa + sb) / 2;
        if (kind === 0 && pl.free(s, 125, 38, 26)) { // big box
          const p = pl.world(s, 125);
          B.bld.color(pick(WAREHOUSE, r())); B.bld.box(p[0], 5, p[2], 52, 10, 76, pl.heading(s), 0);
          B.bld.color('#8f2a24'); B.bld.box(...pl.world(s, 99).map((v, i) => i === 1 ? 7.5 : v), .6, 2.4, 30, pl.heading(s), 0);
          if (pl.free(s, 75, len / 2 - 2, 24, 0)) B.sideRect(dir, sa + 2, sb - 2, front, 98, C.parking);
        } else if (kind === 1 && pl.free(s, 108, len / 2 - 4, 12)) { // strip centre
          const p = pl.world(s, 110);
          B.bld.color(pick(HOUSE_WALLS, r())); B.bld.box(p[0], 3.4, p[2], 20, 6.8, len - 14, pl.heading(s), [1 / 4.5, 1 / 6.8]);
          if (pl.free(s, 75, len / 2 - 2, 24, 0)) B.sideRect(dir, sa + 2, sb - 2, front, 98, C.parking);
        } else if (kind === 2 && pl.free(s, 88, 10, 30)) { // hotel
          const p = pl.world(s, 92), floors = 4 + Math.floor(r() * 3);
          B.bld.color(pick(['#d8c7a8', '#c9b8a0', '#e4dccb', '#9fb0b8'], r())); B.bld.box(p[0], floors * 1.6, p[2], 17, floors * 3.2, 56, pl.heading(s) + Math.PI / 2, [1 / 4, 1 / 3.2]);
          B.bld.color('#5b5f62'); B.bld.box(p[0], floors * 3.2 + .4, p[2], 17.4, .8, 56.4, pl.heading(s) + Math.PI / 2, 0);
          if (pl.free(s, 64, len / 2 - 2, 12, 0)) B.sideRect(dir, sa + 2, sb - 2, front, 78, C.parking);
        } else { // pad sites
          for (let k = 0; k < 2; k++) {
            const ss = sa + len * (k + .5) / 2;
            if (!pl.free(ss, 72, 14, 18)) continue;
            B.sideRect(dir, ss - 26, ss + 26, front, 96, C.parking);
            const p = pl.world(ss, 80);
            B.bld.color(pick(HOUSE_WALLS, r())); B.bld.box(p[0], 2.6, p[2], 15, 5.2, 19, pl.heading(ss), [1 / 4, 1 / 5.2]);
            B.bld.color(pick(ROOFS, r())); B.bld.box(p[0], 5.5, p[2], 16, .6, 20, pl.heading(ss), 0);
          }
        }
        // Tall pole sign readable from the freeway (both faces).
        if (r() < .75 * Math.max(.5, det) && pl.free(s, XS.curb + 6, 7, 7, 0)) {
          const b = BOARDS[Math.floor(hash(Math.floor(sa / 125), dir + 41) * BOARDS.length)];
          const p = pl.world(s, XS.curb + 6), H = 16 + r() * 8;
          B.props.color(C.pole); B.props.cylinder(p[0], 0, p[2], .38, .3, H, 8);
          frame.at(s, Q);
          const spec = { kind: 'board', a: b[0], b: b[1], bg: b[2], fg: b[3] };
          const layout = layoutSign(spec);
          for (const f of [1, -1]) B.signs.push({ spec, layout, x: p[0] + f * Q.tx * .3, y: H + layout.h / 2, z: p[2] + f * Q.tz * .3, fx: f * Q.tx, fz: f * Q.tz, twoSided: true });
          B.props.color(C.signBack); B.props.box(p[0], H + layout.h / 2, p[2], layout.w, layout.h, .55, Math.atan2(Q.tx, -Q.tz));
        }
        for (let k = 0; k < 4 * det; k++) { const ss = sa + r() * len, e = 50 + r() * 4; if (pl.free(ss, e, 3, 3, 1)) { const t = pl.world(ss, e); tree(B, t[0], t[2], r, .8); } }
      } else if (zone === 'office') {
        const s = (sa + sb) / 2;
        if (pl.free(s, 110, 26, 22)) {
          const p = pl.world(s, 110 + r() * 30), floors = 6 + Math.floor(r() * 14), hdg = pl.heading(s) + (r() < .5 ? 0 : .35);
          B.bld.color(pick(GLASS, r())); B.bld.box(p[0], floors * 2, p[2], 30 + r() * 12, floors * 4, 36 + r() * 12, hdg, [1 / 3, 1 / 4]);
          B.bld.color('#6d7377'); B.bld.box(p[0], floors * 4 + 1.5, p[2], 14, 3, 14, hdg, 0);
          const g = pl.world(s, 64);
          if (pl.free(s, 64, 26, 12, 2)) { B.bld.color('#9a9d9c'); B.bld.box(g[0], 6, g[2], 22, 12, 46, pl.heading(s), [1 / 8, 1 / 3]); }
        }
        for (let k = 0; k < 10 * det; k++) { const ss = sa + r() * len, e = 50 + r() * 140; if (pl.free(ss, e, 3, 3, 1)) { const t = pl.world(ss, e); tree(B, t[0], t[2], r); } }
      } else if (zone === 'ind') {
        const s = (sa + sb) / 2, depth = 60 + r() * 30, e = 82 + depth / 2;
        if (pl.free(s, e, len / 2 - 4, depth / 2)) {
          const p = pl.world(s, e), hdg = pl.heading(s);
          B.bld.color(pick(WAREHOUSE, r())); B.bld.box(p[0], 6, p[2], depth, 12, len - 10, hdg, 0);
          B.bld.color('#4b5257');
          for (let k = -4; k <= 4; k++) { const d = pl.world(s + k * 11, 82 - .2); B.bld.box(d[0], 2.2, d[2], .3, 3.6, 3.2, hdg, 0); }
          if (pl.free(s, 66, len / 2 - 2, 15, 0)) B.sideRect(dir, sa + 3, sb - 3, 52, 81, C.apron);
          B.props.color('#e8e8e4');
          for (let k = -3; k <= 3; k += 2) if (r() < .7) { const t = pl.world(s + k * 11, 70); B.props.box(t[0], 2.1, t[2], 16, 3.8, 2.6, hdg, 0); }
        }
      } else if (zone === 'field') {
        for (let k = 0; k < 10 * det; k++) { const ss = sa + r() * len, e = 120 + (r() - .5) * 8; if (pl.free(ss, e, 3, 3, 1)) { const t = pl.world(ss, e); tree(B, t[0], t[2], r); } }
        for (let k = 0; k < 3 * det; k++) { const ss = sa + r() * len, e = 60 + r() * 160; if (pl.free(ss, e, 3, 3, 1)) { const t = pl.world(ss, e); tree(B, t[0], t[2], r, 1.2); } }
      } else { // woods
        for (let k = 0; k < 34 * det; k++) { const ss = sa + r() * len, e = 52 + r() * 170; if (pl.free(ss, e, 3, 3, 1)) { const t = pl.world(ss, e); tree(B, t[0], t[2], r, .9 + r() * .4); } }
      }
    }
  }
}

// ---------- Chunk assembly ----------
// A chunk is built in steps so the work can be spread over several frames
// (a slow Chromebook CPU then never drops a frame while the world streams in).
export function* chunkJob(index, mats, detail = 1, shadows = false) {
  const B = new ChunkBuilder(index, detail); yield;
  corridor(B); yield;
  for (const sp of SPECS) if (sp.c.s >= B.s0 && sp.c.s < B.s1) { crossingGeo(B, sp); yield; }
  signStructures(B); yield;
  scenery(B); yield;
  const group = new THREE.Group();
  const add = (b, mat, cast) => {
    if (b.empty) return null;
    const m = new THREE.Mesh(b.geometry(), mat); m.matrixAutoUpdate = false; m.receiveShadow = shadows; m.castShadow = shadows && cast;
    group.add(m); return m;
  };
  const signs = signMesh(B, B.signs); yield;
  add(B.road, mats.asphalt, false); add(B.mark, mats.marking, false); add(B.props, mats.props, true); add(B.bld, mats.building, true);
  if (signs) { signs.matrixAutoUpdate = false; signs.castShadow = shadows; group.add(signs); }
  return {
    index, group, ox: B.ox, oz: B.oz,
    dispose() { group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o === signs) { o.material.map.dispose(); o.material.dispose(); } } }); },
  };
}
export function buildChunk(index, mats, detail = 1, shadows = false) {
  const job = chunkJob(index, mats, detail, shadows);
  for (;;) { const r = job.next(); if (r.done) return r.value; }
}

// ---------- The Sachse Meet ----------
function buildMeet(mats) {
  const road = new Builder(true, true), mark = new Builder(true, false), props = new Builder(true, false), bld = new Builder(true, true);
  const M = (a, b, y = 0) => { const p = meetToWorld(a, b); return [p.x - MEET_FRAME.x, y, p.z - MEET_FRAME.z]; };
  const hdg = MEET_FRAME.heading, r = rng(4242);
  // Lot surface and stall markings.
  road.color(C.lot); upQuad(road, M(LOT.a0, LOT.b0), M(LOT.a1, LOT.b0), M(LOT.a1, LOT.b1), M(LOT.a0, LOT.b1), [0, 0], [30, 0], [30, 20], [0, 20]);
  mark.color(C.white);
  STALL_ROWS.forEach(b => {
    for (let a = LOT.a0 + 6.55; a < LOT.a1 - 10; a += 2.9) { const p0 = M(a - .06, b - 2.7), p1 = M(a + .06, b - 2.7), p2 = M(a + .06, b + 2.7), p3 = M(a - .06, b + 2.7); upQuad(mark, p0, p1, p2, p3); }
  });
  // Curbs around the lot, open where the connector enters.
  props.color(C.curb);
  const edge = (a0, b0, a1, b1) => { const p = meetToWorld((a0 + a1) / 2, (b0 + b1) / 2); const len = Math.hypot(a1 - a0, b1 - b0); props.box(p.x - MEET_FRAME.x, .12, p.z - MEET_FRAME.z, a0 === a1 ? len : .4, .24, a0 === a1 ? .4 : len, hdg); };
  edge(LOT.a0, LOT.b0, LOT.a1, LOT.b0); edge(LOT.a0, LOT.b1, LOT.a1, LOT.b1); edge(LOT.a0, LOT.b0, LOT.a0, LOT.b1);
  edge(LOT.a1, LOT.b0, LOT.a1, 195); edge(LOT.a1, 205, LOT.a1, LOT.b1);
  // Light poles with lamps.
  for (const p of POLES) { const w = M(p.a, p.b); props.color(C.pole); props.cylinder(w[0], 0, w[2], .22, .14, 9, 6); props.color('#e9e6da'); props.box(w[0], 9.1, w[2], 1.6, .25, .6, hdg); }
  // Connector road (from the lot gate to the frontage road).
  const pts = CONNECTOR.filter(p => p.b > XS.frontOuter - .5);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], da = b.a - a.a, db = b.b - a.b, L = Math.hypot(da, db) || 1, na = db / L, nb = -da / L;
    const q = (p, off) => M(p.a + na * off, p.b + nb * off);
    road.color(C.street); upQuad(road, q(a, -ROAD_HALF), q(a, ROAD_HALF), q(b, ROAD_HALF), q(b, -ROAD_HALF));
    mark.color(C.yellow); upQuad(mark, q(a, -.25), q(a, -.12), q(b, -.12), q(b, -.25)); upQuad(mark, q(a, .12), q(a, .25), q(b, .25), q(b, .12));
    mark.color(C.white); upQuad(mark, q(a, ROAD_HALF - .55), q(a, ROAD_HALF - .4), q(b, ROAD_HALF - .4), q(b, ROAD_HALF - .55)); upQuad(mark, q(a, -ROAD_HALF + .4), q(a, -ROAD_HALF + .55), q(b, -ROAD_HALF + .55), q(b, -ROAD_HALF + .4));
  }
  // Clubhouse with the meet sign, and trees around the lot.
  const hb = M(-235, 300);
  bld.color('#2b2d33'); bld.box(hb[0], 3.6, hb[2], 18, 7.2, 64, hdg, [1 / 4, 1 / 3.6]);
  bld.color('#17181c'); bld.box(hb[0], 7.5, hb[2], 19, .6, 65, hdg, 0);
  const sp = M(-235, 290.8);
  const fx = -MEET_FRAME.nx, fz = -MEET_FRAME.nz;
  const signs = [{ spec: { kind: 'meet' }, x: sp[0], y: 5.2, z: sp[2], fx, fz }];
  // A welcome sign at the connector by the frontage road.
  const ws = M(16, 58);
  props.color(C.steel); props.box(ws[0], 1.6, ws[2], .2, 3.2, .2, hdg);
  signs.push({ spec: { kind: 'board', a: 'SACHSE MEET', b: 'CAR HANGOUT · ALL WELCOME', bg: '#16121c', fg: '#ff6b8f' }, x: ws[0], y: 3.6 + 2.25, z: ws[2], fx: -MEET_FRAME.tx, fz: -MEET_FRAME.tz });
  for (let i = 0; i < 70; i++) {
    const side = i % 4, t = r();
    const a = side < 2 ? LOT.a0 - 8 + t * (LOT.a1 - LOT.a0 + 16) : (side === 2 ? LOT.a0 - 9 - r() * 20 : LOT.a1 + 9 + r() * 25);
    const b = side === 0 ? LOT.b0 - 8 - r() * 20 : side === 1 ? LOT.b1 + 30 + r() * 25 : LOT.b0 + t * (LOT.b1 - LOT.b0);
    if (side === 3 && b < 215) continue;
    const w = M(a, b); tree({ props }, w[0], w[2], r, 1.1);
  }
  const group = new THREE.Group();
  const sm = signMesh({ signs, props }, signs); if (sm) { sm.material.emissiveIntensity = .55; group.add(sm); }
  for (const [b, m] of [[road, mats.asphalt], [mark, mats.marking], [props, mats.props], [bld, mats.building]]) { const mesh = new THREE.Mesh(b.geometry(), m); mesh.matrixAutoUpdate = false; group.add(mesh); }
  // Parked cars at the meet.
  const byType = new Map();
  for (const p of PARKED) { if (!byType.has(p.type)) byType.set(p.type, []); byType.get(p.type).push(p); }
  const m4 = new THREE.Matrix4(), col = new THREE.Color();
  for (const [type, list] of byType) {
    const mesh = fleetMesh(type, list.length);
    list.forEach((p, i) => {
      const w = M(p.a, p.b), h = hdg + p.yaw + Math.PI / 2;
      m4.makeRotationY(-h); m4.setPosition(w[0], 0, w[2]); mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, vehicleColor(p.color, col));
    });
    mesh.count = list.length; mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false;
    group.add(mesh);
  }
  return group;
}

// ---------- Streaming manager ----------
export class World {
  constructor(scene, { range = 900, detail = 1, shadows = false } = {}) {
    this.scene = scene; this.mats = worldMaterials();
    this.root = new THREE.Group(); scene.add(this.root);
    this.chunks = new Map(); this.range = range; this.detail = detail; this.shadows = shadows;
    this.meet = buildMeet(this.mats); this.root.add(this.meet);
    this.buildMs = 0;
  }
  configure({ range, detail, shadows }) {
    const rebuild = detail !== this.detail || shadows !== this.shadows;
    this.range = range; this.detail = detail; this.shadows = shadows;
    if (rebuild) this.clear();
  }
  clear() { this.job = null; for (const c of this.chunks.values()) { this.root.remove(c.group); c.dispose(); } this.chunks.clear(); }
  wanted(s) {
    const ci = Math.floor(wrap(s) / CHUNK), reach = Math.ceil((this.range + 120) / CHUNK), out = [];
    for (let k = 0; k <= reach; k++) for (const sgn of k ? [1, -1] : [1]) out.push(((ci + sgn * k) % CHUNK_COUNT + CHUNK_COUNT) % CHUNK_COUNT);
    return out;
  }
  // Build missing chunks nearest-first within a time budget; drop far ones.
  update(origin, s, budgetMs = 3, force = false) {
    const want = this.wanted(s);
    const t0 = performance.now();
    if (this.job && !want.includes(this.job.index)) this.job = null; // warped away
    for (;;) {
      if (!this.job) {
        const i = want.find(k => !this.chunks.has(k));
        if (i === undefined) break;
        this.job = { index: i, steps: chunkJob(i, this.mats, this.detail, this.shadows) };
      }
      // Run build steps until the frame's budget is spent (always at least one).
      let r;
      do r = this.job.steps.next(); while (!r.done && (force || performance.now() - t0 < budgetMs));
      if (!r.done) break;
      this.chunks.set(this.job.index, r.value); this.root.add(r.value.group); this.job = null;
      if (!force && performance.now() - t0 > budgetMs * .5) break;
    }
    this.buildMs = performance.now() - t0;
    const reach = Math.ceil((this.range + 120) / CHUNK) + 2;
    for (const [i, c] of this.chunks) {
      let dk = Math.abs(i - Math.floor(wrap(s) / CHUNK)); dk = Math.min(dk, CHUNK_COUNT - dk);
      if (dk > reach) { this.root.remove(c.group); c.dispose(); this.chunks.delete(i); continue; }
      c.group.position.set(c.ox - origin.x, 0, c.oz - origin.z);
    }
    this.meet.position.set(MEET_FRAME.x - origin.x, 0, MEET_FRAME.z - origin.z);
    this.meet.visible = Math.hypot(MEET_FRAME.x - origin.x, MEET_FRAME.z - origin.z) < this.range + 600;
  }
  pending(s) { return this.wanted(s).filter(i => !this.chunks.has(i)).length; }
}
