// Northline: the Dallas loop. Main loop, cameras, HUD, audio and multiplayer.
// World coordinates are metres (x east, z south). Rendering uses a floating
// origin at the player's car so a 150 km map keeps full float precision.
import * as THREE from 'three';
import { GLTFLoader } from './assets/GLTFLoader.js';
import { RGBELoader } from './assets/RGBELoader.js';
import { QUALITY, DENSITY } from './performance.js';
import { createCar, stepCar, CAR, speedOf, forwardVector, rightVector, axlePoints, applyContact } from './vehicle.js';
import { frame, XS, LOOP_LENGTH, wrap, loopDelta, roadAt, speedLimitAt, placeAt, nextExit, MILE, GRIP, ROLLING, laneD, places } from './road.js';
import { collideStatic, surfaceUnder, rectOverlap, contactPoint } from './collide.js';
import { SPAWN, MEET_FRAME, lotOutside, connectorOutside, nearMeet } from './meet.js';
import { TrafficSim, TYPES, carPose } from './traffic.js';
import { TrafficRenderer } from './traffic-render.js';
import { World } from './world.js';
import { Environment } from './environment.js';
import { rigBMW, cloneBMW } from './wheels.js';
import { fixBMWGlass } from './car-materials.js';
import { simplifyBMW } from './car-lod.js';
import { cockpit } from './graphics.js';
import { RunState } from './run-state.js';
import { Convoy } from './multiplayer.js';
import { smoothRemote } from './remote-pose.js';

const $ = id => document.getElementById(id), clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const MPH = 2.236936, MASS = [1550, 1350, 2100, 2400, 2300, 7500, 18000];
const store = { get(k, d) { try { return localStorage.getItem('northline-' + k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('northline-' + k, v); } catch { } } };
for (const id of ['quality', 'density', 'handling', 'lighting', 'units', 'view', 'fov', 'motion']) { const v = store.get(id, null); if (v !== null && [...($(id).options || [])].some(o => o.value === v) || (v !== null && $(id).type === 'range')) $(id).value = v; }
let qualityName = QUALITY[$('quality').value] ? $('quality').value : 'balanced', quality = QUALITY[qualityName];

// ---------- Renderer & scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: quality.antialias, powerPreference: 'high-performance', stencil: false });
renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.shadowMap.type = THREE.PCFShadowMap;
$('world').appendChild(renderer.domElement);
let renderRatio = Math.min(devicePixelRatio, quality.pixelRatio); renderer.setPixelRatio(renderRatio);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, .15, 1600); scene.add(camera);
const env = new Environment(scene, renderer);
const world = new World(scene, { range: quality.fogFar, detail: quality.detail, shadows: quality.shadows });
const trafficView = new TrafficRenderer(scene, { kind: quality.carKind });
const interior = cockpit(camera); interior.root.visible = false;
new RGBELoader().load('./assets/sunset.hdr', tex => { tex.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(tex).texture; scene.environmentIntensity = .9; tex.dispose(); pm.dispose(); });

// ---------- State ----------
const origin = { x: SPAWN.x, z: SPAWN.z };
let car = createCar(SPAWN.x, SPAWN.z, SPAWN.heading);
const proj = {}; let sHint = frame.project(car.x, car.z, null, 0, proj).s, playerD = proj.d;
const run = new RunState();
const keys = {};
let started = false, paused = false, editing = false, muted = false, camMode = Number($('view').value) || 2;
let score = 0, combo = 1, comboTimer = 0, odometer = 0, noticeTime = 0, recoveryGrace = 0, stuckTime = 0, invincible = 0, frameCount = 0, fps = 60, lowFpsTime = 0, highFpsTime = 0;
let units = $('units').value, bigMap = false;
const traffic = new TrafficSim({ seed: (Math.random() * 1e9) >>> 0, density: DENSITY[$('density').value] || DENSITY.busy });
const passState = new Map();
let nearCars = [];

// ---------- Player car model ----------
const player = new THREE.Group(); scene.add(player);
const body = new THREE.Group(); body.position.y = .5; player.add(body);
let wheelRig = null, modelReady = false, fullModel = null;
// Simplification per quality: cell size in metres for vertex clustering.
const LOD = { low: { cell: .011, dropInterior: true, aggressive: true }, balanced: { cell: .006, aggressive: true }, high: { cell: .0035 } }, lod = {};
const liteGroup = new THREE.Group(), liteBody = new THREE.Group(); liteBody.position.y = .5; liteGroup.add(liteBody);
function placeholderCar() { const g = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.2, 4.7), new THREE.MeshStandardMaterial({ color: '#3a6fb0', roughness: .4, metalness: .5 })); g.position.y = .1; return g; }
let placeholder = placeholderCar(); body.add(placeholder);
new GLTFLoader().load('./assets/bmw.glb', gltf => {
  const model = gltf.scene;
  let box = new THREE.Box3().setFromObject(model); const size = box.getSize(new THREE.Vector3());
  model.rotation.y = Math.PI; model.scale.setScalar(CAR.length / Math.max(size.x, size.z));
  box.setFromObject(model); const center = box.getCenter(new THREE.Vector3());
  model.position.sub(center); model.position.y -= box.min.y - center.y; model.position.y -= .5;
  model.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; } });
  fixBMWGlass(model);
  // A light copy for other drivers (and the source for Low quality).
  const lite = model.clone(true);
  body.remove(placeholder); body.add(model); fullModel = model;
  player.updateMatrixWorld(true);
  lod.player = simplifyBMW(model, LOD[qualityName]);
  wheelRig = rigBMW(model, player);
  liteBody.add(lite); liteGroup.updateMatrixWorld(true);
  lod.remote = simplifyBMW(lite, { cell: .014, dropInterior: true, aggressive: true });
  lite.traverse(o => { if (o.isMesh) o.castShadow = false; });
  rigBMW(lite, liteGroup);
  modelReady = true; ready();
}, ev => { if (ev.total) $('load-status').textContent = `Loading BMW M4 · ${Math.round(ev.loaded / ev.total * 100)}%`; }, err => { console.error(err); $('load-status').textContent = 'BMW model failed to load; using a stand-in car.'; modelReady = true; ready(); });

function ready() {
  $('start').disabled = false; $('quick-join').disabled = false; $('start').textContent = 'Drive from the Sachse Meet';
  $('load-status').textContent = 'Ready · real Dallas loop · 150 km · ' + quality.label + ' graphics';
  refreshServers();
}

// ---------- Settings ----------
function applyQuality(name) {
  qualityName = QUALITY[name] ? name : 'balanced'; quality = QUALITY[qualityName];
  $('quality').value = $('pause-quality').value = qualityName; store.set('quality', qualityName);
  renderRatio = Math.min(devicePixelRatio, quality.pixelRatio); renderer.setPixelRatio(renderRatio);
  renderer.shadowMap.enabled = quality.shadows;
  env.configure({ fogFar: quality.fogFar, shadows: quality.shadows, clouds: quality.clouds });
  world.configure({ range: quality.fogFar, detail: quality.detail, shadows: quality.shadows });
  trafficView.setKind(quality.carKind);
  camera.far = quality.fogFar + 400; camera.updateProjectionMatrix();
}
applyQuality(qualityName);
env.setTime($('lighting').value);
$('quality').onchange = () => applyQuality($('quality').value);
$('pause-quality').onchange = () => applyQuality($('pause-quality').value);
$('lighting').onchange = () => { env.setTime($('lighting').value); store.set('lighting', $('lighting').value); };
$('density').onchange = () => { traffic.setDensity(DENSITY[$('density').value]); store.set('density', $('density').value); };
$('handling').onchange = () => store.set('handling', $('handling').value);
$('units').onchange = () => { units = $('units').value; store.set('units', units); };
$('view').onchange = () => { camMode = Number($('view').value); store.set('view', camMode); };
$('fov').oninput = () => { $('fov-label').textContent = $('fov').value + '°'; store.set('fov', $('fov').value); };
$('motion').oninput = () => { $('motion-label').textContent = $('motion').value + '%'; store.set('motion', $('motion').value); };
$('fov').oninput(); $('motion').oninput();
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('selected', x === b)); for (const id of ['drive', 'camera', 'convoy']) $('tab-' + id).hidden = id !== b.dataset.tab; });
// Warp list: towns along the loop.
const WARPS = []; { const seen = new Set(); for (const p of places) if (!seen.has(p.name) && p.name !== 'Hebron') { seen.add(p.name); WARPS.push({ name: p.name, s: wrap(p.s + 1500) }); } }
$('warp').replaceChildren(...[new Option('Choose a town…', '')], ...WARPS.map((w, i) => new Option(`${w.name} · ${roadAt(w.s).ref}`, String(i))));

// ---------- Spawning, recovery and teleports ----------
function placeCar(x, z, heading, speed = 0) {
  car = createCar(x, z, heading); car.u = speed;
  // Start in the gear the automatic would pick at that speed.
  const rpmIn = g => speed / CAR.wheelRadius * CAR.gears[g - 1] * CAR.final * 60 / (2 * Math.PI);
  while (car.gear < 6 && rpmIn(car.gear) > 4200) car.gear++;
  sHint = frame.project(x, z, null, 0, proj).s; playerD = proj.d;
  origin.x = x; origin.z = z; recoveryGrace = 2; stuckTime = 0; passState.clear();
  camYaw = heading;
  world.update(origin, sHint, 0, true); // never arrive on unbuilt road
}
function toMeet() { placeCar(SPAWN.x, SPAWN.z, SPAWN.heading); notice('Sachse Meet · take the road out to the frontage road, then the ramp onto PGBT West'); }
function warpTo(i) {
  const w = WARPS[i]; if (!w) return;
  const lane = 2, d = laneD(0, lane), p = frame.toWorld(w.s, d), h = frame.at(w.s).heading;
  placeCar(p.x, p.z, h, speedLimitAt(w.s) / MPH * .95);
  notice(`${w.name} · ${roadAt(w.s).ref} ${roadAt(w.s).cardinal}`);
}
function recover() {
  if (!started || paused || run.lost) return;
  if (nearMeet(car.x, car.z) && (lotOutside(car.x, car.z).depth < 0 || connectorOutside(car.x, car.z).depth < 0)) { toMeet(); return; }
  const dir = playerD < 0 ? 1 : 0, e = Math.abs(playerD);
  let best = 0, bd = Infinity;
  for (let lane = 0; lane < 6; lane++) { const d = Math.abs(Math.abs(laneD(dir, lane)) - e); if (d < bd) { bd = d; best = lane; } }
  const p = frame.toWorld(sHint, laneD(dir, best)), h = frame.at(sHint).heading + (dir ? Math.PI : 0);
  placeCar(p.x, p.z, h, 0); notice('Recovered · crash count kept');
}

// ---------- Input ----------
addEventListener('keydown', e => {
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  const k = e.key.toLowerCase(); keys[k] = true;
  if (e.repeat) return;
  if (e.key === 'Escape') { if (editing) resume(); else pause(); }
  if (k === 'c') cycleCamera();
  if (k === 'v') orbit.yaw = 0;
  if (k === 'b') recover();
  if (k === 'm') { bigMap = !bigMap; document.body.classList.toggle('big-map', bigMap); }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; if (started && !paused && !convoy.code) pause(); });
document.querySelectorAll('[data-key]').forEach(b => { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); keys[b.dataset.key] = true; }; b.onpointerup = b.onpointercancel = () => keys[b.dataset.key] = false; });
let steerAxis = 0;
function readInput(dt) {
  const block = paused || run.lost || !started;
  const left = keys.a || keys.arrowleft, right = keys.d || keys.arrowright;
  // Keyboard steering ramps like a hand on the wheel; the car's rack rate does the rest.
  const target = block ? 0 : (right ? 1 : 0) - (left ? 1 : 0);
  steerAxis = target === 0 ? 0 : clamp(steerAxis + Math.sign(target - steerAxis) * dt * 6, -1, 1);
  return {
    throttle: !block && (keys.w || keys.arrowup) ? 1 : 0,
    brake: block ? 1 : (keys.s || keys.arrowdown ? 1 : 0),
    steer: target === 0 ? 0 : steerAxis,
    handbrake: !block && !!keys[' '], reverse: !block && !!keys.q,
    assist: $('handling').value !== 'sport',
  };
}

// ---------- Menu & pause ----------
function start() {
  if (!modelReady) return;
  initAudio(); run.reset(); score = 0; combo = 1; odometer = 0; started = true; paused = false; editing = false;
  if (!convoy.code) traffic.clear();
  toMeet(); world.update(origin, sHint, 0, true);
  camMode = Number($('view').value); document.body.classList.add('playing');
  $('pause-panel').hidden = true; $('game-over').hidden = true; $('start').textContent = 'Drive from the Sachse Meet';
}
function pause() { if (!started || run.lost) return; paused = !paused; editing = false; $('pause-panel').hidden = !paused; $('pause-stats').textContent = `${Math.round(score).toLocaleString()} points · ${fmtDistance(odometer)} driven · ${placeAt(sHint)}`; for (const k in keys) keys[k] = false; }
function resume() { if (run.lost) return; paused = false; editing = false; $('pause-panel').hidden = true; document.body.classList.add('playing'); }
function cycleCamera() { camMode = (camMode + 1) % 4; $('view').value = String(camMode); }
$('start').onclick = () => { if (editing) { resume(); return; } start(); };
$('pause').onclick = pause; $('resume').onclick = resume; $('restart').onclick = start; $('retry').onclick = start;
$('to-meet').onclick = () => { toMeet(); resume(); };
$('warp').onchange = () => { if ($('warp').value !== '') { warpTo(Number($('warp').value)); $('warp').value = ''; resume(); } };
$('settings').onclick = () => { editing = true; $('pause-panel').hidden = true; document.body.classList.remove('playing'); $('start').textContent = 'Return to driving'; };
$('sound').onclick = () => { muted = !muted; $('sound').textContent = muted ? 'Sound off' : 'Sound on'; };
$('touch-camera').onclick = cycleCamera;
function notice(text, time = 3) { $('notice').textContent = text; noticeTime = time; }

// ---------- Camera ----------
const orbit = { yaw: 0, pitch: .17, distance: 6.4, dragging: false, x: 0, y: 0, last: 0 };
let camYaw = car.heading;
const canvas = renderer.domElement; canvas.style.touchAction = 'none';
canvas.addEventListener('pointerdown', e => { if (!started || paused || editing || e.pointerType === 'touch' && document.querySelector('#touch:hover')) return; camMode = 2; $('view').value = '2'; orbit.dragging = true; orbit.x = e.clientX; orbit.y = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', e => { if (!orbit.dragging) return; orbit.yaw -= (e.clientX - orbit.x) * .006; orbit.pitch = clamp(orbit.pitch + (e.clientY - orbit.y) * .004, .04, 1.1); orbit.x = e.clientX; orbit.y = e.clientY; orbit.last = performance.now(); });
for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(ev, () => { orbit.dragging = false; orbit.last = performance.now(); });
canvas.addEventListener('wheel', e => { if (!started || camMode !== 2) return; e.preventDefault(); orbit.distance = clamp(orbit.distance + e.deltaY * .008, 4.6, 14); }, { passive: false });
const camPos = new THREE.Vector3(), camAim = new THREE.Vector3(), euler = new THREE.Euler(0, 0, 0, 'YXZ');
const angleDamp = (a, b, k, dt) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-k * dt));
function updateCamera(dt) {
  const motion = Number($('motion').value) / 100, speed = speedOf(car);
  const showModel = !(started && !editing && (camMode === 0 || camMode === 3));
  player.visible = showModel; interior.root.visible = started && !editing && camMode === 0;
  const f = forwardVector(car.heading), r = rightVector(car.heading);
  if (!started || editing) { // menu: slow orbit around the car at the meet
    const t = performance.now() / 9000;
    camera.position.set(Math.sin(t) * 7.5, 2.1, Math.cos(t) * 7.5); camera.lookAt(0, .8, 0);
    camera.fov = 48; camera.updateProjectionMatrix(); return;
  }
  if (debug.top) { camera.position.set(0, debug.top, .01); camera.lookAt(0, 0, 0); camera.fov = 60; camera.updateProjectionMatrix(); return; }
  const local = (lf, ly, lr) => camPos.set(f.x * lf + r.x * lr, ly, f.z * lf + r.z * lr);
  if (camMode === 2) {
    // Chase: trails the direction of travel slightly so slides are visible.
    const vel = Math.hypot(car.u, car.v) > 3 ? Math.atan2(car.u * f.x + car.v * r.x, -(car.u * f.z + car.v * r.z)) : car.heading;
    const target = car.u < 1 ? car.heading : car.heading + angleDelta(car.heading, vel) * .45;
    camYaw = angleDamp(camYaw, target, 5.5, dt);
    if (!orbit.dragging && performance.now() - orbit.last > 2200) orbit.yaw = damp(orbit.yaw, 0, 2.2, dt);
    const yaw = camYaw + orbit.yaw, rad = orbit.distance * Math.cos(orbit.pitch);
    camPos.set(-Math.sin(yaw) * rad, 1.05 + Math.sin(orbit.pitch) * orbit.distance, Math.cos(yaw) * rad);
    camera.position.copy(camPos);
    camAim.set(Math.sin(yaw) * 2.2, 1.0, -Math.cos(yaw) * 2.2);
    camera.lookAt(camAim);
    camera.fov = damp(camera.fov, Number($('fov').value) + Math.min(9, speed * .075) * motion, 6, dt);
  } else {
    const seat = camMode === 0 ? [-.24, 1.13, -.37] : camMode === 1 ? [.7, 1.4, 0] : [2.42, .55, 0];
    local(seat[0], seat[1] + body.position.y - .5, seat[2]);
    camera.position.copy(camPos);
    euler.set((camMode === 0 ? -.035 : -.02) + body.rotation.x * .6 * motion, -car.heading, -body.rotation.z * (camMode === 0 ? .5 : .2) * motion);
    camera.quaternion.setFromEuler(euler);
    camera.fov = damp(camera.fov, Number($('fov').value) + (camMode === 3 ? 4 : 0), 6, dt);
  }
  if (invincible > 1.5) { camera.position.x += Math.sin(performance.now() * .07) * .03 * motion; camera.position.y += Math.cos(performance.now() * .063) * .015 * motion; }
  camera.updateProjectionMatrix();
  interior.update({ steer: car.steer * 2, speed: Math.abs(car.u), gear: car.reverse ? 'R' : car.gear, rpm: car.rpm });
}
const angleDelta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// ---------- Physics ----------
const PHYS = 1 / 120;
let accumulator = 0, contacts = [];
const pose = {}, me = { x: 0, z: 0, heading: 0, length: CAR.length, width: CAR.width };
function physicsStep(h, input) {
  const [fa, ra] = axlePoints(car);
  const sf = surfaceUnder(fa.x, fa.z, sHint), sr = surfaceUnder(ra.x, ra.z, sHint);
  car.gripFront = GRIP[sf]; car.gripRear = GRIP[sr]; car.rollingFront = ROLLING[sf]; car.rollingRear = ROLLING[sr];
  const before = { x: car.x, z: car.z };
  stepCar(car, input, h);
  frame.project(car.x, car.z, sHint, 80, proj); sHint = proj.s; playerD = proj.d;
  for (const c of collideStatic(car, sHint)) contacts.push(c);
  if (recoveryGrace <= 0) trafficContacts();
  // Safety net: a non-finite state would poison everything; put the car back on the road.
  if (!Number.isFinite(car.x + car.z + car.u + car.v + car.r + car.heading)) {
    const p = frame.toWorld(Number.isFinite(sHint) ? sHint : 0, laneD(0, 1));
    placeCar(p.x, p.z, frame.at(Number.isFinite(sHint) ? sHint : 0).heading); return;
  }
  odometer += Math.min(10, Math.hypot(car.x - before.x, car.z - before.z));
}
function trafficContacts() {
  me.x = car.x; me.z = car.z; me.heading = car.heading;
  for (const t of nearCars) {
    const p = carPose(t, pose), T = TYPES[t.type];
    if (Math.abs(p.x - car.x) > 16 || Math.abs(p.z - car.z) > 16) continue;
    const other = { x: p.x, z: p.z, heading: p.heading, length: T.length, width: T.width };
    const hit = rectOverlap(me, other); if (!hit) continue;
    const cp = contactPoint(me, hit), fdir = forwardVector(p.heading), mass = MASS[t.type];
    const ov = { vx: fdir.x * t.v, vz: fdir.z * t.v, mass };
    const impact = applyContact(car, cp.x, cp.z, hit.nx, hit.nz, hit.depth, ov, .18, .35);
    me.x = car.x; me.z = car.z;
    contacts.push({ id: 'car-' + t.id, impact });
    const a = frame.at(t.s);
    const along = ((ov.jx || 0) * fdir.x + (ov.jz || 0) * fdir.z) / mass;
    const latV = ((ov.jx || 0) * a.nx + (ov.jz || 0) * a.nz) / mass;
    const push = -(hit.nx * a.nx + hit.nz * a.nz) * hit.depth * CAR.mass / (CAR.mass + mass);
    const lateral = clamp(push + latV * .2, -1.2, 1.2);
    if (!convoy.serverToken && (!convoy.snapshot || convoy.isHost)) { traffic.hit(t.id, along, lateral); continue; }
    if (convoy.serverToken) pendingHits.push([t.id, +along.toFixed(2), +lateral.toFixed(2)]);
    t.v = Math.max(0, t.v + along); t.d += lateral; // local prediction until the next snapshot
  }
}

// ---------- Traffic: local sim or shared snapshot ----------
const remoteTraffic = new Map(); let pendingHits = [];
function sharedTraffic(dt) {
  const snap = convoy.snapshot;
  if (snap && snap.stamp !== sharedTraffic.stamp) {
    sharedTraffic.stamp = snap.stamp;
    const seen = new Set();
    for (const [id, dir, s, d, v, type, color, flags, dv] of snap.traffic) {
      seen.add(id); let c = remoteTraffic.get(id);
      if (!c) { c = { id, dir, s, d, v, type, color, flags, dv }; remoteTraffic.set(id, c); continue; }
      const err = loopDelta(s, c.s);
      c.s = Math.abs(err) > 30 ? s : wrap(c.s + err * .35); c.d += (d - c.d) * .5; c.v = v; c.flags = flags; c.dv = dv; c.type = type; c.color = color; c.dir = dir;
    }
    for (const id of remoteTraffic.keys()) if (!seen.has(id)) remoteTraffic.delete(id);
  }
  for (const c of remoteTraffic.values()) { c.s = wrap(c.s + (c.dir ? -1 : 1) * c.v * dt); c.d += (c.dv || 0) * dt; }
  return [...remoteTraffic.values()];
}
function playersForTraffic() {
  const vs = car.u * Math.cos(angleDelta(frame.at(sHint).heading, car.heading));
  const offroad = Math.abs(playerD) > XS.curb || (nearMeet(car.x, car.z) && lotOutside(car.x, car.z).depth < 0);
  const list = [{ id: 'me', s: sHint, d: playerD, vs, offroad }];
  for (const [id, p] of convoy.players) if (Number.isFinite(p.s)) list.push({ id, s: p.s, d: p.d || 0, vs: p.vs || 0, offroad: !!p.offroad });
  return list;
}

// ---------- Near misses & scoring (nohesi style) ----------
function scoring(cars, dt) {
  const f = forwardVector(car.heading), r = rightVector(car.heading), speed = speedOf(car);
  comboTimer -= dt; if (comboTimer <= 0 && combo > 1) { combo = 1; }
  if (speed > 12 && !run.lost) score += speed * dt * .2 * combo;
  for (const t of cars) {
    const p = carPose(t, pose), dx = p.x - car.x, dz = p.z - car.z;
    if (dx * dx + dz * dz > 900) { passState.delete(t.id); continue; }
    const along = dx * f.x + dz * f.z, lat = dx * r.x + dz * r.z, prev = passState.get(t.id);
    passState.set(t.id, along);
    if (prev === undefined || !(prev > 0 && along <= 0)) continue;
    const gap = Math.abs(lat) - (TYPES[t.type].width + CAR.width) / 2;
    const closing = speed - t.v;
    if (speed > 24 && closing > 2 && invincible <= 0 && gap < 1.25) {
      const pts = Math.round((gap < .5 ? 600 : 350) * combo);
      score += pts; combo = Math.min(10, combo + .5); comboTimer = 4;
      notice(`${gap < .5 ? 'INSANE' : 'Close'} pass  +${pts}`, 1.4);
    } else if (speed > 20 && closing > 2) score += 25;
  }
}

// ---------- Multiplayer ----------
const remoteCars = new Map();
const convoy = new Convoy(status => { $('room-status').textContent = status; $('online-status').textContent = status; if (convoy.code) $('room-code').value = convoy.code; }, welcome => { start(); if (Number.isFinite(welcome.x) && Number.isFinite(welcome.z)) placeCar(welcome.x, welcome.z, welcome.heading || SPAWN.heading); notice('Joined ' + (welcome.name || 'convoy')); });
$('quick-join').onclick = () => { if (modelReady) convoy.joinServer('', $('driver-name').value); };
$('refresh-servers').onclick = refreshServers;
async function refreshServers() {
  const list = $('server-list'); list.textContent = 'Loading servers…';
  try { const r = await fetch('/api/rooms'); if (!r.ok) throw Error(); const rooms = await r.json(); list.replaceChildren(); for (const room of rooms) { const b = document.createElement('button'); b.textContent = room.name + ' · ' + room.players + '/20 drivers'; b.disabled = room.players >= 20 || !modelReady; b.onclick = () => convoy.joinServer(room.id, $('driver-name').value); list.append(b); } }
  catch { list.textContent = 'Server list unavailable. Start the Node server or use a private room.'; }
}
$('host').onclick = () => convoy.open(true, '', $('driver-name').value);
$('join').onclick = () => convoy.open(false, $('room-code').value, $('driver-name').value);
$('leave').onclick = () => convoy.leave();
function remoteModel() {
  if (fullModel) return cloneBMW(liteGroup);
  return { model: placeholderCar(), rig: { update() { } } };
}
function updatePeers(dt, now) {
  const local = { x: +car.x.toFixed(2), z: +car.z.toFixed(2), s: +sHint.toFixed(1), d: +playerD.toFixed(2), vs: +car.u.toFixed(2), speed: +car.u.toFixed(2), heading: +car.heading.toFixed(4), steer: +car.steer.toFixed(3), score: Math.round(score), offroad: Math.abs(playerD) > XS.curb, hits: pendingHits.splice(0) };
  const hostTraffic = convoy.isHost ? (peer => traffic.snapshot(peer ? peer.s : sHint, 1300)) : null;
  convoy.tick(now, local, hostTraffic);
  for (const [id, p] of convoy.players) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    let rc = remoteCars.get(id);
    if (!rc) { const m = remoteModel(); rc = { mesh: m.model, rig: m.rig, pose: { x: p.x, z: p.z, heading: p.heading || 0, steer: 0 } }; scene.add(rc.mesh); remoteCars.set(id, rc); }
    smoothRemote(rc.pose, p, dt);
    const dx = rc.pose.x - origin.x, dz = rc.pose.z - origin.z;
    rc.mesh.visible = dx * dx + dz * dz < quality.trafficRange ** 2;
    rc.mesh.position.set(dx, 0, dz); rc.mesh.rotation.set(0, -rc.pose.heading, 0);
    rc.rig.update((p.speed || 0) * dt, rc.pose.steer);
    if (convoy.isHost && Array.isArray(p.hits)) { for (const [tid, along, lat] of p.hits.slice(0, 8)) traffic.hit(tid, clamp(along, -15, 15), clamp(lat, -1.5, 1.5)); p.hits = []; }
  }
  for (const [id, rc] of remoteCars) if (!convoy.players.has(id)) { scene.remove(rc.mesh); remoteCars.delete(id); }
  if (frameCount % 30 === 0) {
    $('leaderboard').replaceChildren();
    if (convoy.code) [{ name: $('driver-name').value + ' (you)', score }, ...convoy.players.values()].sort((a, b) => b.score - a.score).slice(0, 8).forEach((p, i) => { const row = document.createElement('div'); row.textContent = `${i + 1}  ${p.name}  ·  ${Math.round(p.score).toLocaleString()}`; $('leaderboard').append(row); });
  }
}

// ---------- Audio: a simple straight-six from two oscillators and noise ----------
let audio, eng, eng2, gain, filt, windGain, tyreGain;
function initAudio() {
  if (audio) { audio.resume(); return; }
  try {
    audio = new AudioContext(); gain = audio.createGain(); gain.gain.value = 0; gain.connect(audio.destination);
    eng = audio.createOscillator(); eng.type = 'sawtooth'; eng2 = audio.createOscillator(); eng2.type = 'square';
    filt = audio.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 300; filt.Q.value = 2.5;
    const g2 = audio.createGain(); g2.gain.value = .35; eng.connect(filt); eng2.connect(g2).connect(filt); filt.connect(gain); eng.start(); eng2.start();
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const src = audio.createBufferSource(); src.buffer = noise; src.loop = true;
    const wf = audio.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 600; windGain = audio.createGain(); windGain.gain.value = 0;
    const tf = audio.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 1100; tf.Q.value = 4; tyreGain = audio.createGain(); tyreGain.gain.value = 0;
    src.connect(wf).connect(windGain).connect(audio.destination); src.connect(tf).connect(tyreGain).connect(audio.destination); src.start();
  } catch { audio = null; }
}
function updateAudio() {
  if (!audio) return;
  const t = audio.currentTime, on = !muted && started && !paused && !run.lost, speed = speedOf(car);
  const fire = car.rpm / 60 * 3; // six cylinders, four-stroke: 3 pulses per revolution
  gain.gain.setTargetAtTime(on ? .018 + car.throttle * .022 : 0, t, .08);
  eng.frequency.setTargetAtTime(fire / 2, t, .05); eng2.frequency.setTargetAtTime(fire, t, .05);
  filt.frequency.setTargetAtTime(220 + car.throttle * 900 + car.rpm * .12, t, .08);
  windGain.gain.setTargetAtTime(on ? Math.min(.07, speed * speed / 90000) : 0, t, .2);
  tyreGain.gain.setTargetAtTime(on ? clamp((Math.abs(car.slipRear) + Math.abs(car.slipFront) - .09) * .25, 0, .05) : 0, t, .05);
}

// ---------- HUD ----------
const mini = $('minimap').getContext('2d'), miniBase = document.createElement('canvas');
const MAP_PTS = []; for (let s = 0; s < LOOP_LENGTH; s += 300) { const p = frame.at(s); MAP_PTS.push([p.x, p.z]); }
const mapBounds = MAP_PTS.reduce((b, [x, z]) => ({ x0: Math.min(b.x0, x), x1: Math.max(b.x1, x), z0: Math.min(b.z0, z), z1: Math.max(b.z1, z) }), { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });
function mapXY(x, z, size) { const sc = (size - 24) / Math.max(mapBounds.x1 - mapBounds.x0, mapBounds.z1 - mapBounds.z0); return [12 + (x - mapBounds.x0) * sc + ((size - 24) - (mapBounds.x1 - mapBounds.x0) * sc) / 2, 12 + (z - mapBounds.z0) * sc + ((size - 24) - (mapBounds.z1 - mapBounds.z0) * sc) / 2]; }
function drawMiniBase(size) {
  miniBase.width = miniBase.height = size; const g = miniBase.getContext('2d');
  g.lineJoin = 'round'; g.lineWidth = Math.max(3, size / 50); g.strokeStyle = '#e0423a'; g.beginPath();
  MAP_PTS.forEach(([x, z], i) => { const [a, b] = mapXY(x, z, size); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.stroke();
  g.font = `${Math.max(9, size / 22)}px Arial`; g.fillStyle = '#dfe5ea';
  for (const p of places) { if (['Sachse', 'Plano', 'Carrollton', 'Irving', 'Grand Prairie', 'Duncanville', 'Hutchins', 'Mesquite', 'Rowlett'].includes(p.name) && p.s < LOOP_LENGTH - 3000) { const q = frame.at(p.s), [a, b] = mapXY(q.x, q.z, size); g.fillText(p.name, a + 5, b - 3); } }
  const [mx, mz] = mapXY(MEET_FRAME.x, MEET_FRAME.z, size); g.fillStyle = '#4ad66d'; g.beginPath(); g.arc(mx, mz, Math.max(3, size / 45), 0, 7); g.fill();
}
function drawMinimap() {
  const cv = $('minimap'), size = bigMap ? 560 : 190;
  if (cv.width !== size) { cv.width = cv.height = size; }
  if (miniBase.width !== size) drawMiniBase(size);
  mini.clearRect(0, 0, size, size); mini.drawImage(miniBase, 0, 0);
  const [px, pz] = mapXY(car.x, car.z, size), f = forwardVector(car.heading), k = Math.max(6, size / 26);
  mini.fillStyle = '#ffffff'; mini.strokeStyle = '#000'; mini.lineWidth = 1.5; mini.beginPath();
  mini.moveTo(px + f.x * k, pz + f.z * k); mini.lineTo(px - f.x * k * .6 - f.z * k * .5, pz - f.z * k * .6 + f.x * k * .5); mini.lineTo(px - f.x * k * .6 + f.z * k * .5, pz - f.z * k * .6 - f.x * k * .5); mini.closePath(); mini.fill(); mini.stroke();
  for (const rc of remoteCars.values()) { const [a, b] = mapXY(rc.pose.x, rc.pose.z, size); mini.fillStyle = '#5ee6ff'; mini.beginPath(); mini.arc(a, b, 3, 0, 7); mini.fill(); }
}
const fmtDistance = m => units === 'mph' ? (m / MILE).toFixed(1) + ' mi' : (m / 1000).toFixed(1) + ' km';
function exitDistance(m) {
  if (units !== 'mph') return m < 950 ? Math.round(m / 50) * 50 + ' m' : (m / 1000).toFixed(1) + ' km';
  const mi = m / MILE; return mi < .2 ? Math.round(m * 3.28084 / 100) * 100 + ' ft' : mi < 1 ? (Math.round(mi * 4) / 4 || .25) + ' mi' : mi.toFixed(1) + ' mi';
}
function shieldHTML(ref) { const el = $('route-shield'); el.className = 'shield ' + (/^I-/.test(ref) ? 'interstate' : 'toll'); el.textContent = ref.replace('I-', ''); }
let lastRef = '';
function updateHUD() {
  const speed = Math.abs(car.u);
  $('speed').textContent = Math.round(units === 'mph' ? speed * MPH : speed * 3.6); $('speed-unit').textContent = units === 'mph' ? 'mph' : 'km/h';
  $('gear').textContent = car.reverse ? 'R' : speed < .5 && !car.throttle ? 'N' : car.gear;
  $('rpm').style.width = `${clamp(car.rpm / 7300 * 100, 0, 100)}%`;
  $('score').textContent = Math.floor(score).toLocaleString(); $('combo').textContent = combo > 1 ? `${combo.toFixed(1)}×` : '';
  $('odometer').textContent = fmtDistance(odometer); $('condition').textContent = `CRASHES ${run.crashes} / 5`;
  $('camera-label').textContent = ['DRIVER', 'HOOD', 'CHASE', 'BUMPER'][camMode];
  $('performance').textContent = `${Math.round(fps)} FPS · ${quality.label} · ${renderer.getPixelRatio().toFixed(2)}x`;
  $('assists').textContent = [car.esc > .05 ? 'ESC' : '', car.tcs > .05 ? 'TCS' : '', car.abs ? 'ABS' : ''].filter(Boolean).join(' · ');
  const atMeet = nearMeet(car.x, car.z) && Math.abs(playerD) > XS.curb - 1;
  const dir = playerD < 0 ? 1 : 0, road = roadAt(sHint, dir);
  if (road.ref !== lastRef) { shieldHTML(road.ref); lastRef = road.ref; }
  $('route-dir').textContent = atMeet ? 'SACHSE MEET' : (Math.abs(playerD) > XS.frontInner - 1 ? 'FRONTAGE · ' : '') + road.cardinal;
  $('place').textContent = placeAt(sHint) + ', TX';
  $('limit').querySelector('b').textContent = Math.abs(playerD) > XS.frontInner - 1 ? 45 : speedLimitAt(sHint);
  const nx = nextExit(dir, sHint, 30);
  if (nx) {
    const ex = nx.exit;
    $('exit-name').textContent = (ex.num ? 'Exit ' + ex.num + ' · ' : '') + [...ex.shields.slice(0, 1), ...ex.streets.slice(0, 1)].join(' · ');
    $('exit-dist').textContent = exitDistance(nx.distance);
    $('next-exit').classList.toggle('meet', !!ex.meet);
  }
  drawMinimap();
}

// ---------- Crash handling ----------
function crash() {
  combo = 1; invincible = 2; notice('Crash ' + run.crashes + ' / 5');
  if (run.lost) { car.u = car.v = car.r = 0; for (const k in keys) keys[k] = false; $('game-over').hidden = false; $('pause-panel').hidden = true; $('final-stats').textContent = `${Math.round(score).toLocaleString()} points · ${fmtDistance(odometer)}`; }
}

// ---------- Main loop ----------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(raw, .05); last = now;
  if (raw > 0) fps = damp(fps, 1 / Math.max(raw, .001), 3, dt);
  frameCount++;
  const live = started && (!paused || convoy.code) && !debug.freeze;

  // Traffic first (one step per frame), then fixed-step player physics.
  let cars;
  if (convoy.snapshot && !convoy.isHost) cars = sharedTraffic(started ? dt : 0);
  else { if (started) traffic.step(paused && !convoy.code || debug.freeze ? 0 : dt, playersForTraffic()); cars = traffic.cars; }
  nearCars = cars.filter(t => Math.abs(loopDelta(t.s, sHint)) < 60);

  if (live && !run.lost) {
    accumulator = Math.min(accumulator + dt, PHYS * 8); contacts = [];
    while (accumulator >= PHYS) { physicsStep(PHYS, readInput(PHYS)); accumulator -= PHYS; }
    recoveryGrace = Math.max(0, recoveryGrace - dt); invincible = Math.max(0, invincible - dt);
    if (run.step(dt, contacts)) crash();
    const throttle = keys.w || keys.arrowup;
    if (throttle && speedOf(car) < 1.5 && contacts.length) { stuckTime += dt; if (stuckTime > 1.5) recover(); } else stuckTime = 0;
    if (!paused) scoring(cars, dt);
  }
  // Floating origin: the render origin sits on the car.
  origin.x = car.x; origin.z = car.z;
  player.position.set(0, 0, 0); player.rotation.y = -car.heading;
  body.rotation.set(car.pitch * .8, 0, -car.roll * .9);
  if (wheelRig) wheelRig.update(live ? car.u * dt : 0, car.steer);

  world.update(origin, sHint);
  trafficView.update(cars, origin, origin, quality.trafficRange, convoy.snapshot && !convoy.isHost ? null : c => traffic.flags(c));
  if (started || convoy.code) updatePeers(dt, now);
  updateCamera(dt);
  env.update(camera, origin, player.position);
  if (frameCount % 6 === 0 && started) updateHUD();
  if (noticeTime > 0) { noticeTime -= dt; if (noticeTime <= 0) $('notice').textContent = ''; }
  updateAudio();
  adaptResolution(dt);
  renderer.render(scene, camera);
}
function adaptResolution(dt) {
  if (!started || paused) return;
  if (fps < 50) { lowFpsTime += dt; highFpsTime = 0; } else if (fps > 58) { highFpsTime += dt; lowFpsTime = 0; } else { lowFpsTime = highFpsTime = 0; }
  const max = Math.min(devicePixelRatio, quality.pixelRatio);
  if (lowFpsTime > 2 && renderRatio > quality.minRatio + .01) { renderRatio = Math.max(quality.minRatio, renderRatio - .1); renderer.setPixelRatio(renderRatio); lowFpsTime = 0; }
  if (highFpsTime > 6 && renderRatio < max - .01) { renderRatio = Math.min(max, renderRatio + .05); renderer.setPixelRatio(renderRatio); highFpsTime = 0; }
}
world.update(origin, sHint, 0, true);
requestAnimationFrame(loop);
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

window.gameDiagnostics = () => ({
  started, paused, modelReady, s: Math.round(sHint), d: +playerD.toFixed(2), x: car.x, z: car.z, speed: speedOf(car), mph: Math.abs(car.u) * MPH, gear: car.gear, score, crashes: run.crashes,
  traffic: traffic.cars.length, nearCars: nearCars.length, camera: camMode, fps: Math.round(fps), chunks: world.chunks.size, pending: world.pending(sHint),
  drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio: renderer.getPixelRatio(), quality: qualityName,
  place: placeAt(sHint), road: roadAt(sHint, playerD < 0 ? 1 : 0), peers: convoy.players.size, room: convoy.code, lod,
});
const debug = { freeze: false, top: 0 };
window.gameDebug = Object.assign(debug, {
  warpTo, toMeet, placeCar, keys, world, traffic, frame, orbit, env, camera,
  // Put the car at (s, d) facing along the road (dir from the sign of d).
  view(s, d, yawOffset = 0, mode = 2) { const p = frame.toWorld(s, d), h = frame.at(s).heading + (d < 0 ? Math.PI : 0); placeCar(p.x, p.z, h); orbit.yaw = yawOffset; orbit.last = performance.now() + 1e9; camMode = mode; world.update(origin, sHint, 0, true); },
});Object.defineProperty(debug, 'car', { get: () => car }); // live, not a copy

