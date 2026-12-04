// Low-poly road vehicles for traffic, built once from side profiles.
// Each model is one geometry with per-vertex colour, a paint mask (tinted per
// instance) and a lamp id (tail, indicators, headlights, brake light).
import * as THREE from './assets/three.module.js';
import { mergeGeometries } from './assets/BufferGeometryUtils.js';

export const LAMP = { NONE: 0, TAIL: 1, LEFT: 2, RIGHT: 3, HEAD: 4, BRAKE: 5 };
const GLASS = '#18222a', DARK = '#16181b', TRIM = '#2a2d31', CHROME = '#a9adb1', WHITE = '#e6e7e3';

function finish(geo, color, paint, lamp) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count, c = new THREE.Color(color);
  const col = new Float32Array(n * 3), p = new Float32Array(n), l = new Float32Array(n);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; p[i] = paint; l[i] = lamp; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('paint', new THREE.BufferAttribute(p, 1));
  geo.setAttribute('lamp', new THREE.BufferAttribute(l, 1));
  return geo;
}
// Side profile in (forward, up) extruded across the width; front faces -z.
function profile(points, width, color, paint = 1, { bevel = .05, x = 0, arches = [] } = {}) {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
  // Optional bottom edge with wheel arches, from front to rear.
  // The outline ends at the rear bottom, so arches run rear -> front over the top.
  if (arches.length) {
    const bottom = points[points.length - 1][1];
    for (const [f, r] of [...arches].sort((a, b) => a[0] - b[0])) {
      const cy = Math.max(bottom + .02, r * .9);
      shape.lineTo(f - r, bottom);
      shape.absarc(f, cy, r, Math.PI, 0, true);
      shape.lineTo(f + r, bottom);
    }
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, steps: 1, curveSegments: 6 });
  geo.translate(0, 0, -(width - bevel * 2) / 2);
  geo.rotateY(Math.PI / 2);
  geo.translate(x, 0, 0);
  return finish(geo, color, paint, LAMP.NONE);
}
function box(w, h, d, x, y, f, color, paint = 0, lamp = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, -f);
  return finish(geo, color, paint, lamp);
}
// Lamps, bumpers, grille and mirrors common to cars.
function details(parts, { L, W, tailY, headY, bumperY = .42, glassTop = 1.4, grille = true, tailW = .42, tall = false }) {
  const rear = -L / 2, front = L / 2;
  for (const s of [-1, 1]) {
    parts.push(box(tailW, .13, .07, s * (W / 2 - tailW / 2 - .06), tailY, rear - .01, '#5a0a08', 0, LAMP.TAIL));
    parts.push(box(.16, .08, .07, s * (W / 2 - .14), tailY - .14, rear - .01, '#5a2a00', 0, s < 0 ? LAMP.LEFT : LAMP.RIGHT));
    parts.push(box(.38, .11, .07, s * (W / 2 - .3), headY, front + .01, '#cfd3d6', 0, LAMP.HEAD));
    parts.push(box(.12, .07, .07, s * (W / 2 - .07), headY - .02, front - .02, '#6a3a00', 0, s < 0 ? LAMP.LEFT : LAMP.RIGHT));
    // Mirrors.
    if (!tall) parts.push(box(.2, .12, .1, s * (W / 2 + .06), glassTop - .42, front * .2 + .45, '#222', 1));
  }
  parts.push(box(.34, .045, .05, 0, glassTop - .03, rear * .72, '#5a0a08', 0, LAMP.BRAKE));
  parts.push(box(W - .1, .16, .1, 0, bumperY - .1, front + .02, TRIM, 0));
  parts.push(box(W - .1, .16, .1, 0, bumperY - .1, rear - .02, TRIM, 0));
  if (grille) parts.push(box(W * .45, .17, .06, 0, headY - .05, front + .015, DARK, 0));
  parts.push(box(.5, .14, .02, 0, bumperY + .12, rear - .03, '#d8d8cf', 0)); // licence plate
}

function sedan() {
  const L = 4.85, W = 1.85, parts = [];
  parts.push(profile([[2.38, .3], [2.42, .62], [2.05, .82], [.78, .99], [-1.75, 1.03], [-2.36, .98], [-2.42, .56], [-2.38, .3]], W, '#fff', 1, { arches: [[1.42, .4], [-1.4, .4]] }));
  parts.push(profile([[.78, .98], [.22, 1.42], [-.98, 1.44], [-1.72, 1.0]], W - .32, GLASS, 0, { bevel: .04 }));
  parts.push(profile([[.18, 1.42], [-.95, 1.44], [-.95, 1.47], [.15, 1.465]], W - .42, '#fff', 1, { bevel: .03 }));
  details(parts, { L, W, tailY: .86, headY: .7, glassTop: 1.42 });
  return { parts, L, W, wheels: [[1.42, .36], [-1.4, .36]] };
}
function compact() {
  const L = 4.4, W = 1.78, parts = [];
  parts.push(profile([[2.16, .3], [2.2, .62], [1.82, .82], [.68, .98], [-1.95, 1.02], [-2.2, .9], [-2.2, .5], [-2.16, .3]], W, '#fff', 1, { arches: [[1.32, .38], [-1.3, .38]] }));
  parts.push(profile([[.68, .97], [.1, 1.4], [-1.55, 1.42], [-2.05, 1.0]], W - .3, GLASS, 0, { bevel: .04 }));
  parts.push(profile([[.06, 1.4], [-1.5, 1.42], [-1.5, 1.45], [.03, 1.44]], W - .4, '#fff', 1, { bevel: .03 }));
  details(parts, { L, W, tailY: .95, headY: .7, glassTop: 1.42 });
  return { parts, L, W, wheels: [[1.32, .34], [-1.3, .34]] };
}
function suv() {
  const L = 4.95, W = 1.96, parts = [];
  parts.push(profile([[2.44, .38], [2.48, .78], [2.12, 1.02], [.92, 1.12], [-2.38, 1.14], [-2.48, 1.0], [-2.48, .56], [-2.44, .38]], W, '#fff', 1, { arches: [[1.5, .45], [-1.45, .45]] }));
  parts.push(profile([[.92, 1.11], [.28, 1.68], [-2.2, 1.7], [-2.4, 1.14]], W - .3, GLASS, 0, { bevel: .04 }));
  parts.push(profile([[.24, 1.68], [-2.18, 1.7], [-2.18, 1.76], [.2, 1.74]], W - .36, '#fff', 1, { bevel: .03 }));
  parts.push(box(W - .3, .05, 1.7, 0, 1.79, -.9, '#1f2226', 0)); // roof rails
  details(parts, { L, W, tailY: 1.05, headY: .88, bumperY: .55, glassTop: 1.7 });
  return { parts, L, W, wheels: [[1.5, .4], [-1.45, .4]] };
}
function pickup() {
  const L = 5.9, W = 2.03, parts = [];
  parts.push(profile([[2.92, .42], [2.95, .98], [2.62, 1.24], [1.05, 1.3], [-.42, 1.3], [-.42, .42]], W, '#fff', 1, { arches: [[1.88, .5]] }));
  parts.push(profile([[1.05, 1.29], [.45, 1.9], [-.36, 1.92], [-.4, 1.3]], W - .26, GLASS, 0, { bevel: .04 }));
  parts.push(profile([[.42, 1.9], [-.36, 1.92], [-.36, 1.96], [.4, 1.94]], W - .3, '#fff', 1, { bevel: .03 }));
  // Open bed: floor, side walls and tailgate.
  parts.push(profile([[-.45, .42], [-.45, 1.28], [-2.95, 1.28], [-2.95, .42]], W, '#fff', 1, { arches: [[-1.86, .5]] }));
  parts.push(box(W - .3, .06, 2.4, 0, 1.25, -1.7, '#202224', 0));
  parts.push(box(1.28, .09, .9, 0, 1.08, 2.25, CHROME, 0)); // big grille surround
  details(parts, { L, W, tailY: 1.05, headY: 1.02, bumperY: .62, glassTop: 1.9 });
  return { parts, L, W, wheels: [[1.88, .43], [-1.86, .43]] };
}
function van() {
  const L = 5.15, W = 2.0, parts = [];
  parts.push(profile([[2.54, .36], [2.58, .74], [2.1, 1.0], [1.4, 1.1], [-2.48, 1.12], [-2.58, .98], [-2.58, .5], [-2.54, .36]], W, '#fff', 1, { arches: [[1.6, .42], [-1.5, .42]] }));
  parts.push(profile([[1.42, 1.09], [.5, 1.74], [-2.35, 1.76], [-2.5, 1.12]], W - .26, GLASS, 0, { bevel: .04 }));
  parts.push(profile([[.46, 1.74], [-2.33, 1.76], [-2.33, 1.8], [.42, 1.79]], W - .3, '#fff', 1, { bevel: .03 }));
  details(parts, { L, W, tailY: 1.1, headY: .84, bumperY: .5, glassTop: 1.76 });
  return { parts, L, W, wheels: [[1.6, .38], [-1.5, .38]] };
}
function boxTruck() {
  const L = 8.2, W = 2.45, parts = [];
  parts.push(profile([[4.08, .55], [4.1, 1.35], [3.85, 2.55], [2.45, 2.62], [2.45, .55]], 2.3, '#fff', 1, { arches: [[3.25, .55]] }));
  parts.push(box(2.0, .75, .08, 0, 2.05, 4.02, GLASS, 0)); // windscreen
  parts.push(box(W, 2.85, 6.0, 0, 2.05, -.95, WHITE, 0)); // cargo box
  parts.push(box(W - .1, .3, 6.0, 0, .62, -.95, '#2b2c2e', 0)); // chassis rail
  parts.push(box(W - .2, .5, .12, 0, .66, -4.0, '#333', 0));
  for (const s of [-1, 1]) {
    parts.push(box(.22, .5, .08, s * (W / 2 - .2), 1.0, -4.08, '#5a0a08', 0, LAMP.TAIL));
    parts.push(box(.18, .16, .08, s * (W / 2 - .2), .7, -4.08, '#5a2a00', 0, s < 0 ? LAMP.LEFT : LAMP.RIGHT));
    parts.push(box(.34, .2, .08, s * .78, 1.05, 4.11, '#cfd3d6', 0, LAMP.HEAD));
    parts.push(box(.12, .1, .08, s * 1.06, 1.05, 4.1, '#6a3a00', 0, s < 0 ? LAMP.LEFT : LAMP.RIGHT));
    parts.push(box(.08, .38, .2, s * 1.3, 2.0, 3.7, DARK, 0));
  }
  parts.push(box(2.3, .25, .12, 0, .62, 4.12, TRIM, 0));
  return { parts, L, W, wheels: [[3.25, .5], [-2.6, .5]] };
}
function semi() {
  const L = 21.5, W = 2.6, parts = [], f0 = L / 2;
  // Tractor with sleeper cab and long hood.
  parts.push(profile([[f0 - .02, .62], [f0, 1.55], [f0 - .35, 2.0], [f0 - 1.9, 2.15], [f0 - 2.2, 3.05], [f0 - 3.0, 3.25], [f0 - 4.6, 3.3], [f0 - 4.6, .62]], 2.5, '#fff', 1, { arches: [[f0 - 1.15, .58]] }));
  parts.push(box(2.1, .8, .08, 0, 2.6, f0 - 2.15, GLASS, 0));
  parts.push(box(2.3, .9, 1.2, 0, 3.65, f0 - 3.9, '#fff', 1)); // roof fairing
  parts.push(box(1.3, .9, .08, 0, 1.25, f0 + .02, CHROME, 0)); // grille
  for (const s of [-1, 1]) {
    parts.push(box(.36, .2, .08, s * .95, 1.0, f0 + .02, '#cfd3d6', 0, LAMP.HEAD));
    parts.push(box(.12, .12, .08, s * 1.18, 1.0, f0, '#6a3a00', 0, s < 0 ? LAMP.LEFT : LAMP.RIGHT));
    parts.push(box(.16, .95, .16, s * 1.15, 3.2, f0 - 4.4, CHROME, 0)); // exhaust stacks
    parts.push(box(.6, .55, 1.6, s * 1.05, .85, f0 - 3.2, CHROME, 0)); // fuel tanks
  }
  // Trailer.
  parts.push(box(W, 3.0, 16.0, 0, 2.6, -2.75, WHITE, .15));
  parts.push(box(W - .2, .35, 16.0, 0, .95, -2.75, '#4a4c4f', 0));
  for (const s of [-1, 1]) {
    parts.push(box(.2, .42, .07, s * (W / 2 - .25), 1.15, -f0 - .01, '#5a0a08', 0, LAMP.TAIL));
    parts.push(box(.18, .15, .07, s * (W / 2 - .25), .85, -f0 - .01, '#5a2a00', 0, s < 0 ? LAMP.LEFT : LAMP.RIGHT));
  }
  parts.push(box(W - .3, .12, .1, 0, .58, -f0 + .1, '#c33', 0)); // under-ride bar
  return { parts, L, W, wheels: [[f0 - 1.15, .52], [f0 - 4.95, .52], [f0 - 6.25, .52], [-f0 + 2.4, .52], [-f0 + 1.1, .52]] };
}

const BUILDERS = [sedan, compact, suv, pickup, van, boxTruck, semi];
export function buildVehicle(type) {
  const model = BUILDERS[type]();
  const geometry = mergeGeometries(model.parts);
  model.parts.forEach(p => p.dispose());
  geometry.computeBoundingSphere();
  return { geometry, wheels: model.wheels, length: model.L, width: model.W };
}

// A shared wheel: tyre with a lighter rim face, axis along x.
export function buildWheel() {
  const tyre = new THREE.CylinderGeometry(1, 1, .26, 12, 1);
  tyre.rotateZ(Math.PI / 2);
  const rimL = new THREE.CylinderGeometry(.62, .62, .02, 10, 1); rimL.rotateZ(Math.PI / 2); rimL.translate(.135, 0, 0);
  const rimR = rimL.clone(); rimR.translate(-.27, 0, 0);
  const parts = [finish(tyre, '#151617', 0, 0), finish(rimL, '#8d9196', 0, 0), finish(rimR, '#8d9196', 0, 0)];
  const g = mergeGeometries(parts);
  parts.forEach(p => p.dispose());
  return g;
}

// Patch a material so the paint mask takes the instance colour and lamps glow
// from a per-instance light state (x: brake, y: left, z: right signal).
export function vehicleMaterial(kind = 'standard') {
  const mat = kind === 'lambert'
    ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .35, envMapIntensity: .9 });
  mat.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float paint;\nattribute float lamp;\nattribute vec3 lights;\nvarying vec3 vLampEmit;')
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor.xyz *= instanceColor.xyz;', 'vColor.xyz *= mix(vec3(1.0), instanceColor.xyz, paint);') + `
        vec3 lampEmit = vec3(0.0);
        if (lamp > 0.5 && lamp < 1.5) lampEmit = vec3(1.0, .04, .02) * (.45 + 2.6 * lights.x);
        else if (lamp > 1.5 && lamp < 2.5) lampEmit = vec3(1.0, .42, 0.0) * 3.2 * lights.y;
        else if (lamp > 2.5 && lamp < 3.5) lampEmit = vec3(1.0, .42, 0.0) * 3.2 * lights.z;
        else if (lamp > 3.5 && lamp < 4.5) lampEmit = vec3(1.0, .96, .86) * .55;
        else if (lamp > 4.5) lampEmit = vec3(1.0, .04, .02) * 3.0 * lights.x;
        vLampEmit = lampEmit;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLampEmit;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vLampEmit;');
  };
  mat.customProgramCacheKey = () => 'vehicle-' + kind;
  return mat;
}
