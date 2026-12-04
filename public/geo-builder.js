// Tiny triangle accumulator: one per material per chunk, flushed to a single
// BufferGeometry. Coordinates are local to the chunk origin (float precision).
import * as THREE from './assets/three.module.js';

export class Builder {
  constructor(colors = false, uvs = true) { this.p = []; this.n = []; this.uv = uvs ? [] : null; this.c = colors ? [] : null; this.col = [1, 1, 1]; }
  color(hexOrArr) { if (Array.isArray(hexOrArr)) this.col = hexOrArr; else { const c = new THREE.Color(hexOrArr); this.col = [c.r, c.g, c.b]; } return this; }
  tri(a, b, c, ua, ub, uc, flipNormal = false) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
    if (flipNormal) { nx = -nx; ny = -ny; nz = -nz; }
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    if (this.uv) this.uv.push(ua ? ua[0] : 0, ua ? ua[1] : 0, ub ? ub[0] : 0, ub ? ub[1] : 0, uc ? uc[0] : 0, uc ? uc[1] : 0);
    if (this.c) { const [r, g, bb] = this.col; this.c.push(r, g, bb, r, g, bb, r, g, bb); }
  }
  // Quad a-b-c-d counter-clockwise when seen from the front.
  quad(a, b, c, d, ua, ub, uc, ud) { this.tri(a, b, c, ua, ub, uc); this.tri(a, c, d, ua, uc, ud); }
  // Upward-facing strip from two polylines of [x,y,z] (left, right) in travel order.
  strip(left, right, uL, uR) {
    for (let i = 0; i < left.length - 1; i++) {
      this.quad(left[i], right[i], right[i + 1], left[i + 1], uL && uL[i], uR && uR[i], uR && uR[i + 1], uL && uL[i + 1]);
    }
  }
  // Axis-aligned box rotated about y (heading: clockwise from north, forward = -z at 0).
  box(cx, cy, cz, w, h, l, heading = 0, uvScale = 0) {
    const s = Math.sin(heading), c = Math.cos(heading);
    // local x -> right (c, s), local forward -> (s, -c)
    const P = (lx, ly, lf) => [cx + c * lx + s * lf, cy + ly, cz + s * lx - c * lf];
    const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2, f0 = -l / 2, f1 = l / 2;
    const su = Array.isArray(uvScale) ? uvScale[0] : uvScale, sv = Array.isArray(uvScale) ? uvScale[1] : uvScale;
    const u = su ? (a, b) => [a * su, b * sv] : () => null;
    // top
    this.quad(P(x0, y1, f0), P(x1, y1, f0), P(x1, y1, f1), P(x0, y1, f1));
    // sides (front: +f, back: -f, right: +x, left: -x)
    this.quad(P(x0, y0, f1), P(x0, y1, f1), P(x1, y1, f1), P(x1, y0, f1), u(0, 0), u(0, h), u(w, h), u(w, 0));
    this.quad(P(x1, y0, f0), P(x1, y1, f0), P(x0, y1, f0), P(x0, y0, f0), u(0, 0), u(0, h), u(w, h), u(w, 0));
    this.quad(P(x1, y0, f1), P(x1, y1, f1), P(x1, y1, f0), P(x1, y0, f0), u(0, 0), u(0, h), u(l, h), u(l, 0));
    this.quad(P(x0, y0, f0), P(x0, y1, f0), P(x0, y1, f1), P(x0, y0, f1), u(0, 0), u(0, h), u(l, h), u(l, 0));
    if (y0 + cy > .05) this.quad(P(x0, y0, f1), P(x1, y0, f1), P(x1, y0, f0), P(x0, y0, f0));
  }
  // Gable roof on top of a box footprint.
  roof(cx, cy, cz, w, h, l, heading) {
    const s = Math.sin(heading), c = Math.cos(heading);
    const P = (lx, ly, lf) => [cx + c * lx + s * lf, cy + ly, cz + s * lx - c * lf];
    const a = P(-w / 2, 0, -l / 2), b = P(w / 2, 0, -l / 2), cc = P(w / 2, 0, l / 2), d = P(-w / 2, 0, l / 2), r0 = P(0, h, -l / 2), r1 = P(0, h, l / 2);
    this.quad(b, cc, r1, r0); this.quad(d, a, r0, r1);
    this.tri(a, b, r0); this.tri(cc, d, r1);
  }
  // Low-poly vertical cylinder / cone.
  cylinder(cx, cy, cz, r0, r1, h, sides = 6) {
    for (let i = 0; i < sides; i++) {
      const a0 = i / sides * Math.PI * 2, a1 = (i + 1) / sides * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r0, cy, cz + Math.sin(a0) * r0], p1 = [cx + Math.cos(a1) * r0, cy, cz + Math.sin(a1) * r0];
      const q0 = [cx + Math.cos(a0) * r1, cy + h, cz + Math.sin(a0) * r1], q1 = [cx + Math.cos(a1) * r1, cy + h, cz + Math.sin(a1) * r1];
      this.quad(p1, p0, q0, q1);
    }
  }
  // Rounded low-poly crown (octahedron-ish blob) for trees.
  blob(cx, cy, cz, rx, ry, rz, jitter = 0) {
    const ring = 6, top = [cx, cy + ry, cz], bot = [cx, cy - ry * .7, cz], mid = [];
    for (let i = 0; i < ring; i++) {
      const a = i / ring * Math.PI * 2 + jitter;
      mid.push([cx + Math.cos(a) * rx * (.85 + .3 * ((i * 7 + jitter * 10) % 3) / 3), cy + ry * .1 * ((i % 2) - .5), cz + Math.sin(a) * rz]);
    }
    for (let i = 0; i < ring; i++) {
      const m0 = mid[i], m1 = mid[(i + 1) % ring];
      this.tri(top, m1, m0); this.tri(bot, m0, m1);
    }
  }
  // Extrude a cross-section along a path. path: [{x, z, nx, nz}] (n = right of
  // travel); profile: [[d, y]] from right-bottom over the top to left-bottom.
  extrude(path, profile) {
    for (let k = 0; k < path.length - 1; k++) {
      const p0 = path[k], p1 = path[k + 1];
      for (let j = 0; j < profile.length - 1; j++) {
        const [da, ya] = profile[j], [db, yb] = profile[j + 1];
        this.quad([p0.x + p0.nx * da, ya, p0.z + p0.nz * da], [p1.x + p1.nx * da, ya, p1.z + p1.nz * da], [p1.x + p1.nx * db, yb, p1.z + p1.nz * db], [p0.x + p0.nx * db, yb, p0.z + p0.nz * db]);
      }
    }
  }
  get empty() { return this.p.length === 0; }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    if (this.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}
