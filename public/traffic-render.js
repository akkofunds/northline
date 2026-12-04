// Draws traffic with one instanced mesh per vehicle type (wheels baked in),
// per-instance paint and lamp states, plus one instanced blob-shadow layer.
import * as THREE from './assets/three.module.js';
import { mergeGeometries } from './assets/BufferGeometryUtils.js';
import { buildVehicle, buildWheel, vehicleMaterial } from './car-models.js';
import { TYPES, PAINTS, FLAG, carPose } from './traffic.js';

const PAINT = PAINTS.map(p => new THREE.Color(p));
export const vehicleColor = (i, out = new THREE.Color()) => out.copy(PAINT[i % PAINT.length]);

let MODELS = null;
function models() {
  if (MODELS) return MODELS;
  const wheel = buildWheel();
  MODELS = TYPES.map((T, type) => {
    const v = buildVehicle(type), parts = [v.geometry];
    for (const [f, r] of v.wheels) for (const side of [-1, 1]) {
      const g = wheel.clone(); g.scale(1, r, r); g.translate(side * (v.width / 2 - .16), r, -f); parts.push(g);
    }
    const geometry = mergeGeometries(parts); parts.forEach(p => p.dispose());
    geometry.computeBoundingSphere();
    return { geometry, length: v.length, width: v.width };
  });
  wheel.dispose();
  return MODELS;
}
const sharedMaterials = {};
export function fleetMaterial(kind = 'lambert') { return sharedMaterials[kind] || (sharedMaterials[kind] = vehicleMaterial(kind)); }

// An instanced mesh for one vehicle type with its own `lights` attribute.
export function fleetMesh(type, max, kind = 'lambert') {
  const src = models()[type].geometry, g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(src.attributes)) g.setAttribute(k, a);
  g.boundingSphere = src.boundingSphere;
  const lights = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); lights.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('lights', lights);
  const mesh = new THREE.InstancedMesh(g, fleetMaterial(kind), max);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, PAINT[0]); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0; mesh.frustumCulled = false;
  return mesh;
}

function shadowTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 12; i++) { g.fillStyle = `rgba(0,0,0,${.085})`; const k = i * 2.6; g.beginPath(); g.roundRect(4 + k, 6 + k * 1.4, 56 - 2 * k, 116 - 2.8 * k, 14); g.fill(); }
  const t = new THREE.CanvasTexture(c); return t;
}

export class TrafficRenderer {
  constructor(scene, { kind = 'lambert', max = 420 } = {}) {
    this.group = new THREE.Group(); scene.add(this.group);
    this.max = max; this.kind = kind;
    this.meshes = TYPES.map((T, i) => fleetMesh(i, max, kind));
    this.meshes.forEach(m => this.group.add(m));
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-Math.PI / 2);
    this.shadows = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), max);
    this.shadows.frustumCulled = false; this.shadows.renderOrder = 1; this.shadows.count = 0;
    this.group.add(this.shadows);
    this.pose = {}; this.col = new THREE.Color();
  }
  setKind(kind) {
    if (kind === this.kind) return;
    this.kind = kind; for (const m of this.meshes) m.material = fleetMaterial(kind);
  }
  // cars: [{id, dir, s, d, v, dv, type, color, flags}] (sim cars need `flags`).
  update(cars, origin, center, range, flagsOf) {
    const counts = new Array(TYPES.length).fill(0);
    let sc = 0;
    const r2 = range * range, cx = center.x, cz = center.z;
    for (const car of cars) {
      const p = carPose(car, this.pose);
      const dx = p.x - cx, dz = p.z - cz;
      if (dx * dx + dz * dz > r2) continue;
      const mesh = this.meshes[car.type], i = counts[car.type];
      if (i >= this.max) continue;
      counts[car.type]++;
      const c = Math.cos(p.heading), s = Math.sin(p.heading), x = p.x - origin.x, z = p.z - origin.z;
      // Slight nose dive under braking (pitch about the car's x axis).
      const te = mesh.instanceMatrix.array, o = i * 16;
      te[o] = c; te[o + 1] = 0; te[o + 2] = s; te[o + 3] = 0;
      te[o + 4] = 0; te[o + 5] = 1; te[o + 6] = 0; te[o + 7] = 0;
      te[o + 8] = -s; te[o + 9] = 0; te[o + 10] = c; te[o + 11] = 0;
      te[o + 12] = x; te[o + 13] = 0; te[o + 14] = z; te[o + 15] = 1;
      const col = mesh.instanceColor.array, k = i * 3, paint = PAINT[car.color % PAINT.length];
      col[k] = paint.r; col[k + 1] = paint.g; col[k + 2] = paint.b;
      const flags = flagsOf ? flagsOf(car) : car.flags || 0, L = mesh.geometry.attributes.lights.array;
      L[k] = flags & FLAG.BRAKE ? 1 : 0; L[k + 1] = flags & FLAG.LEFT ? 1 : 0; L[k + 2] = flags & FLAG.RIGHT ? 1 : 0;
      if (sc < this.max) {
        const T = TYPES[car.type], se = this.shadows.instanceMatrix.array, so = sc * 16, w = T.width + .7, l = T.length + .9;
        se[so] = c * w; se[so + 1] = 0; se[so + 2] = s * w; se[so + 3] = 0;
        se[so + 4] = 0; se[so + 5] = 1; se[so + 6] = 0; se[so + 7] = 0;
        se[so + 8] = -s * l; se[so + 9] = 0; se[so + 10] = c * l; se[so + 11] = 0;
        se[so + 12] = x; se[so + 13] = .03; se[so + 14] = z; se[so + 15] = 1;
        sc++;
      }
    }
    this.meshes.forEach((m, t) => {
      m.count = counts[t];
      if (counts[t]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.geometry.attributes.lights.needsUpdate = true; }
    });
    this.shadows.count = sc; this.shadows.instanceMatrix.needsUpdate = true;
    return counts.reduce((a, b) => a + b, 0);
  }
}
