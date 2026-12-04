// Freeway traffic for both carriageways, shared by the browser and room server.
//
// Car following uses the Intelligent Driver Model (IDM); lane changes use MOBIL
// (incentive + safety) with a US keep-right bias, trucks out of the left lane,
// turn signals before every move and a smooth 3-5 s lateral manoeuvre. Cars
// live only near players: they spawn beyond the fog at the window edges and
// despawn far behind, so a 150 km loop costs the same as a short one.
import { LOOP_LENGTH, wrap, loopDelta, XS, speedLimitAt, frame } from './road.js';

export const TYPES = [
  { name: 'sedan', length: 4.85, width: 1.85, height: 1.45, share: 24, accel: 1.9 },
  { name: 'compact', length: 4.4, width: 1.78, height: 1.44, share: 11, accel: 1.8 },
  { name: 'suv', length: 4.95, width: 1.96, height: 1.76, share: 27, accel: 1.7 },
  { name: 'pickup', length: 5.9, width: 2.03, height: 1.95, share: 19, accel: 1.6 },
  { name: 'van', length: 5.15, width: 2.0, height: 1.8, share: 5, accel: 1.4 },
  { name: 'box', length: 8.2, width: 2.45, height: 3.4, share: 5, accel: .9, truck: true },
  { name: 'semi', length: 21.5, width: 2.6, height: 4.1, share: 9, accel: .7, truck: true },
];
const SHARE_TOTAL = TYPES.reduce((t, x) => t + x.share, 0);
export const PAINTS = ['#e9ebec', '#1b1d21', '#8a9097', '#c3c6c8', '#7d1d1f', '#1f3a5f', '#3b4a3f', '#b7a68a', '#5e6770', '#d2d0c9', '#9b2b22', '#2a5d8f', '#53361f', '#f2f2ee', '#40464c', '#c9a227'];
export const MAIN_LANES = 4, LANES = 6; // 4 freeway lanes + 2 frontage-road lanes per direction
export const SPAWN_EDGE = 1300, KEEP_RANGE = 1600, HIDDEN_RANGE = 1050;
export const FLAG = { BRAKE: 1, LEFT: 2, RIGHT: 4, HAZARD: 8 };

const laneE = lane => lane < MAIN_LANES ? XS.inner + (lane + .5) * XS.lane : XS.frontInner + (lane - MAIN_LANES + .5) * XS.frontLane;
const smooth = t => t * t * (3 - 2 * t);
const MPH = .44704;

export class TrafficSim {
  constructor({ seed = 1, density = 11, frontage = true } = {}) {
    this.seed = seed >>> 0 || 1; this.density = density; this.frontage = frontage;
    this.cars = []; this.nextId = 1; this.time = 0; this.byId = new Map();
    this.lanes = Array.from({ length: 2 }, () => Array.from({ length: LANES }, () => []));
    this.spawnGap = new Map(); this.lastPlayerS = new Map();
  }
  rand() { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return this.seed / 4294967296; }
  gauss() { return (this.rand() + this.rand() + this.rand() - 1.5) * 1.41; }
  laneDensity(lane) { return lane < MAIN_LANES ? this.density * (lane === 0 ? .8 : lane === 3 ? 1.1 : 1) : (this.frontage ? 2.2 : 0); }
  setDensity(density) { this.density = density; this.spawnGap.clear(); }
  clear() { this.cars.length = 0; this.byId.clear(); this.lastPlayerS.clear(); this.spawnGap.clear(); }

  make(dir, lane, s, v) {
    let pick = this.rand() * SHARE_TOTAL, type = 0;
    for (; type < TYPES.length - 1; type++) { pick -= TYPES[type].share; if (pick <= 0) break; }
    const frontage = lane >= MAIN_LANES;
    // Texas: trucks keep out of the left lane; frontage roads get local traffic.
    if (TYPES[type].truck && (frontage || lane === 0)) type = frontage ? 3 : 0;
    const T = TYPES[type];
    const limit = (frontage ? 45 : speedLimitAt(s)) * MPH;
    const driver = this.gauss();
    const v0 = limit * (T.truck ? .94 + driver * .03 : 1.05 + driver * .065 + (lane === 0 ? .04 : 0));
    const car = {
      id: this.nextId++, dir, lane, s: wrap(s), d: (dir ? -1 : 1) * laneE(lane), dv: 0,
      v: Math.max(0, Math.min(v ?? v0, v0)), v0, type, color: Math.floor(this.rand() * PAINTS.length),
      T: T.truck ? 1.8 + this.rand() * .4 : 1.05 + this.rand() * .7, a: T.accel * (.85 + this.rand() * .3), b: T.truck ? 1.6 : 2.2 + this.rand() * .6,
      politeness: .1 + this.rand() * .4, lc: null, blink: 0, blinkTime: 0, decide: 1 + this.rand() * 3,
      braking: false, hazard: 0, acc: 0, len: T.length, wid: T.width,
    };
    this.cars.push(car); this.byId.set(car.id, car);
    return car;
  }
  progress(car) { return car.dir ? wrap(-car.s) : car.s; }
  // Lateral lane coordinate (fractional while changing lanes).
  laneOf(car) { return car.lc ? car.lc.from + (car.lc.to - car.lc.from) * smooth(Math.min(1, car.lc.t / car.lc.dur)) : car.lane; }

  rebuildLanes() {
    for (const dirLanes of this.lanes) for (const l of dirLanes) l.length = 0;
    for (const car of this.cars) {
      car.p = this.progress(car);
      this.lanes[car.dir][car.lane].push(car);
      if (car.lc && car.lc.from !== car.lane) this.lanes[car.dir][car.lc.from].push(car);
    }
    for (const dirLanes of this.lanes) for (const l of dirLanes) l.sort((x, y) => x.p - y.p);
  }
  // Nearest car ahead / behind a progress value in a lane (binary search).
  neighbours(dir, lane, p, self) {
    const list = this.lanes[dir][lane], n = list.length;
    const out = { ahead: null, behind: null, ga: Infinity, gb: Infinity };
    if (!n) return out;
    let lo = 0, hi = n;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid].p < p) lo = mid + 1; else hi = mid; }
    for (let k = 0; k < n; k++) { const o = list[(lo + k) % n]; if (o === self) continue; let d = o.p - p; if (d < 0) d += LOOP_LENGTH; out.ahead = o; out.ga = d; break; }
    for (let k = 1; k <= n; k++) { const o = list[((lo - k) % n + n) % n]; if (o === self) continue; let d = p - o.p; if (d < 0) d += LOOP_LENGTH; out.behind = o; out.gb = d; break; }
    return out;
  }
  idm(car, gap, leadV) {
    const v = car.v, s0 = 2.2, dvv = v - leadV;
    const sStar = s0 + Math.max(0, v * car.T + v * dvv / (2 * Math.sqrt(car.a * car.b)));
    const free = 1 - Math.pow(v / Math.max(1, car.v0), 4);
    return car.a * (free - Math.pow(sStar / Math.max(.5, gap), 2));
  }
  // Players as obstacles in a lane band.
  playerLeader(car, laneE0, players) {
    let best = null, bg = Infinity;
    const e0 = laneE0, sign = car.dir ? -1 : 1;
    for (const pl of players) {
      if (pl.offroad) continue;
      const pe = sign * pl.d;
      if (Math.abs(pe - e0) > (car.wid + 2) / 2 + .35) continue;
      const ahead = sign * loopDelta(pl.s, car.s);
      if (ahead > 0 && ahead < bg) { bg = ahead; best = pl; }
    }
    if (!best) return null;
    return { gap: bg - (car.len + 4.8) / 2, v: Math.max(0, (car.dir ? -1 : 1) * best.vs) };
  }
  accelInLane(car, lane, players, extra = null) {
    const n = this.neighbours(car.dir, lane, car.p, car);
    let acc = n.ahead ? this.idm(car, n.ga - (n.ahead.len + car.len) / 2, n.ahead.hazard ? 0 : n.ahead.v) : this.idm(car, 400, car.v0);
    const pl = this.playerLeader(car, laneE(lane), players);
    if (pl) acc = Math.min(acc, this.idm(car, pl.gap, pl.v));
    if (extra) acc = Math.min(acc, this.idm(car, extra.gap, extra.v));
    return { acc, n };
  }

  decideLaneChange(car, players) {
    if (car.lane >= MAIN_LANES || car.hazard || car.v < 3) return;
    const T = TYPES[car.type];
    const cur = this.accelInLane(car, car.lane, players);
    let best = null, bestGain = 0;
    for (const to of [car.lane - 1, car.lane + 1]) {
      if (to < 0 || to >= MAIN_LANES) continue;
      if (T.truck && to === 0) continue;
      const { acc, n } = this.accelInLane(car, to, players);
      // Safety: room ahead, and the new follower must not brake hard.
      if (n.ahead && n.ga - (n.ahead.len + car.len) / 2 < 3 + car.v * .45) continue;
      let followerLoss = 0;
      if (n.behind) {
        const gap = n.gb - (n.behind.len + car.len) / 2;
        if (gap < 4 + n.behind.v * .5) continue;
        const after = this.idm(n.behind, gap, car.v);
        if (after < -3.2) continue;
        followerLoss = Math.min(0, after - n.behind.acc);
      }
      // Players behind in the target lane count as followers too.
      const sign = car.dir ? -1 : 1;
      let blocked = false;
      for (const pl of players) {
        const pe = sign * pl.d, behind = -sign * loopDelta(pl.s, car.s);
        if (Math.abs(pe - laneE(to)) < 2.6 && behind > -car.len && behind < 8 + Math.max(0, sign * pl.vs - car.v) * 2.2) blocked = true;
      }
      if (blocked) continue;
      const keepRight = to > car.lane ? (T.truck ? .55 : .32) : -.2;
      const gain = acc - cur.acc + car.politeness * followerLoss + keepRight;
      if (gain > .22 && gain > bestGain) { bestGain = gain; best = to; }
    }
    // Occasional unprompted moves keep lane use varied, as on a real freeway.
    if (best === null && this.rand() < .04) {
      const to = car.lane + (this.rand() < .5 ? -1 : 1);
      if (to >= (T.truck ? 1 : 0) && to < MAIN_LANES) {
        const n = this.neighbours(car.dir, to, car.p, car);
        if ((!n.ahead || n.ga > 45) && (!n.behind || n.gb > 40)) best = to;
      }
    }
    if (best !== null) { car.blink = best < car.lane ? -1 : 1; car.blinkTime = 1.1 + this.rand() * 1.4; car.lcTarget = best; }
  }

  step(dt, players = []) {
    if (dt <= 0) return;
    this.time += dt;
    this.rebuildLanes();
    for (const car of this.cars) {
      let acc;
      if (car.hazard > 0) {
        car.hazard -= dt; acc = -Math.min(4, car.v * 1.2 + 1);
        if (car.hazard <= 0) { car.hazard = 0; car.decide = .5; }
      } else {
        const lanesToCheck = car.lc ? [car.lc.from, car.lc.to] : [car.lane];
        acc = Infinity;
        for (const l of lanesToCheck) acc = Math.min(acc, this.accelInLane(car, l, players).acc);
        // Cars waiting to merge slow slightly to find a gap.
        if (car.blink && !car.lc) acc = Math.min(acc, car.a * .3);
      }
      car.acc = Math.max(-9, Math.min(car.a, acc));
    }
    for (const car of this.cars) {
      const before = car.v;
      car.v = Math.max(0, car.v + car.acc * dt);
      car.braking = car.acc < -.6 || (car.v < 1 && before < 1) || car.hazard > 0;
      const ds = (car.v + before) / 2 * dt;
      car.s = wrap(car.s + (car.dir ? -ds : ds));
      // Lane-change state machine: signal, check again, move, cancel signal.
      if (!car.hazard) {
        car.decide -= dt;
        if (!car.blink && !car.lc && car.decide <= 0) { car.decide = 1.5 + this.rand() * 3; this.decideLaneChange(car, players); }
        if (car.blink && !car.lc) {
          car.blinkTime -= dt;
          if (car.blinkTime <= 0) {
            const to = car.lcTarget, n = this.neighbours(car.dir, to, this.progress(car), car);
            const clear = (!n.ahead || n.ga - (n.ahead.len + car.len) / 2 > 2 + car.v * .35) && (!n.behind || n.gb - (n.behind.len + car.len) / 2 > 3 + n.behind.v * .4);
            if (clear) { car.lc = { from: car.lane, to, t: 0, dur: Math.max(2.6, 4.6 - car.v / 25 + this.rand()) }; car.lane = to; }
            else if (car.blinkTime < -3) { car.blink = 0; car.decide = 2; }
          }
        }
      }
      const oldD = car.d;
      if (car.lc) {
        car.lc.t += dt;
        if (car.lc.t >= car.lc.dur * .75) car.blink = 0;
        if (car.lc.t >= car.lc.dur) car.lc = null;
      }
      const targetD = (car.dir ? -1 : 1) * laneE(this.laneOf(car));
      car.d = car.hazard ? car.d : car.d + (targetD - car.d) * Math.min(1, dt * (car.lc ? 12 : 2.5));
      car.dv = (car.d - oldD) / dt;
    }
    this.windowTimer = (this.windowTimer || 0) - dt;
    if (this.windowTimer <= 0 || players.some(pl => !this.lastPlayerS.has(pl.id))) { this.windowTimer = .2; this.rebuildLanes(); this.manageWindow(players); }
  }

  // Spawn at window edges beyond the fog, despawn far from every player.
  manageWindow(players) {
    if (!players.length) return;
    let filled = false;
    for (const pl of players) {
      const last = this.lastPlayerS.get(pl.id);
      if (last === undefined || Math.abs(loopDelta(pl.s, last)) > 600) { this.fill(pl.s, players); filled = true; }
      this.lastPlayerS.set(pl.id, pl.s);
    }
    for (const id of this.lastPlayerS.keys()) if (!players.some(pl => pl.id === id)) this.lastPlayerS.delete(id);
    if (filled) this.rebuildLanes();
    const near = s => { let m = Infinity; for (const pl of players) m = Math.min(m, Math.abs(loopDelta(s, pl.s))); return m; };
    for (let i = this.cars.length - 1; i >= 0; i--) {
      if (near(this.cars[i].s) > KEEP_RANGE) { this.byId.delete(this.cars[i].id); this.cars.splice(i, 1); }
    }
    for (const pl of players) for (const edge of [-1, 1]) {
      const se = wrap(pl.s + edge * SPAWN_EDGE);
      if (near(se) < HIDDEN_RANGE) continue;
      for (let dir = 0; dir < 2; dir++) for (let lane = 0; lane < LANES; lane++) {
        const density = this.laneDensity(lane); if (!density) continue;
        const key = `${pl.id}:${edge}:${dir}:${lane}`;
        if (!this.spawnGap.has(key)) this.spawnGap.set(key, this.sampleGap(density));
        const n = this.neighbours(dir, lane, dir ? wrap(-se) : se, null);
        const nearCar = n.ga < n.gb ? n.ahead : n.behind, nearest = Math.min(n.ga, n.gb);
        // Spawn only where cars flow in from beyond the edge (or the lane is empty).
        const inflow = !nearCar || nearest > KEEP_RANGE || (dir ? -1 : 1) * edge < 0 || Math.abs(loopDelta(nearCar.s, pl.s)) < SPAWN_EDGE - 5;
        if (nearest > this.spawnGap.get(key) && (!nearCar || nearest - nearCar.len / 2 > 24) && inflow) {
          this.make(dir, lane, se, nearCar && nearest < 400 ? nearCar.v : undefined);
          this.spawnGap.set(key, this.sampleGap(density));
        }
      }
    }
  }
  sampleGap(density) { const mean = 1000 / density; return Math.max(26, mean * (.35 + this.rand() * 1.3)); }
  fill(center, players) {
    for (let i = this.cars.length - 1; i >= 0; i--) {
      let keep = false;
      for (const pl of players) if (pl.s !== center && Math.abs(loopDelta(this.cars[i].s, pl.s)) < KEEP_RANGE) keep = true;
      if (!keep && Math.abs(loopDelta(this.cars[i].s, center)) < KEEP_RANGE) { this.byId.delete(this.cars[i].id); this.cars.splice(i, 1); }
    }
    for (let dir = 0; dir < 2; dir++) for (let lane = 0; lane < LANES; lane++) {
      const density = this.laneDensity(lane); if (!density) continue;
      let off = -SPAWN_EDGE + this.rand() * 40;
      while (off < SPAWN_EDGE) {
        const s = wrap(center + off);
        // Keep the area right around the player clear on (re)spawn.
        let clearOfPlayers = true;
        for (const pl of players) if (Math.abs(loopDelta(s, pl.s)) < 45 && lane < MAIN_LANES && dir === 0) clearOfPlayers = false;
        let len = 5;
        if (clearOfPlayers) len = this.make(dir, lane, s).len;
        off += Math.max(this.sampleGap(density), len + 8);
      }
    }
  }

  // Player collision: slow the car, push it sideways and put the hazards on.
  hit(id, alongDv, lateral) {
    const car = this.byId.get(id); if (!car) return;
    car.v = Math.max(0, car.v + alongDv);
    car.d += lateral; car.lc = null; car.blink = 0;
    if (Math.abs(alongDv) + Math.abs(lateral) * 4 > 2.5) car.hazard = 7 + this.rand() * 5;
  }
  flags(car) {
    const blinkOn = (this.time * 1.6 + car.id * .37) % 1 < .55;
    return (car.braking ? FLAG.BRAKE : 0) | (car.hazard ? (blinkOn ? FLAG.LEFT | FLAG.RIGHT | FLAG.HAZARD : FLAG.HAZARD) : (blinkOn && car.blink < 0 ? FLAG.LEFT : 0) | (blinkOn && car.blink > 0 ? FLAG.RIGHT : 0));
  }
  // Compact network snapshot of cars near s.
  snapshot(s, range = 1000) {
    const out = [];
    for (const c of this.cars) if (Math.abs(loopDelta(c.s, s)) < range) out.push([c.id, c.dir, +c.s.toFixed(2), +c.d.toFixed(2), +c.v.toFixed(2), c.type, c.color, this.flags(c), +c.dv.toFixed(2)]);
    return out;
  }
}

// World pose of a traffic car: road heading plus the lane-change yaw.
const tmp = {};
export function carPose(car, out = {}) {
  frame.at(car.s, tmp);
  out.x = tmp.x + tmp.nx * car.d; out.z = tmp.z + tmp.nz * car.d;
  const lateral = car.dir ? -(car.dv || 0) : (car.dv || 0);
  out.heading = tmp.heading + (car.dir ? Math.PI : 0) + Math.atan2(lateral, Math.max(3, car.v));
  return out;
}
