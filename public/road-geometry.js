// Shared, data-free geometry helpers for the loop centerline.
// Used by the browser, the room server and tools/build-map.mjs so every
// consumer derives identical arc-length coordinates from the same points.

export const SAMPLE_STEP = 4; // metres between centerline samples

// Decode [x0,z0,dx1,dz1,...] decimetre deltas into metre points.
export function decodePoints(encoded) {
  const out = [];
  let x = 0, z = 0;
  for (let i = 0; i < encoded.length; i += 2) {
    x += encoded[i]; z += encoded[i + 1];
    out.push([x / 10, z / 10]);
  }
  return out;
}

export function encodePoints(points) {
  const out = [];
  let px = 0, pz = 0;
  for (const [x, z] of points) {
    const qx = Math.round(x * 10), qz = Math.round(z * 10);
    out.push(qx - px, qz - pz);
    px = qx; pz = qz;
  }
  return out;
}

// Closed uniform Catmull-Rom subdivision, then exact arc-length resampling.
export function buildSamples(points, step = SAMPLE_STEP, subdivisions = 6) {
  const n = points.length, dense = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let k = 0; k < subdivisions; k++) {
      const t = k / subdivisions, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  const m = dense.length, cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = dense[i], b = dense[(i + 1) % m];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const total = cum[m], count = Math.round(total / step), ds = total / count;
  const x = new Float64Array(count), z = new Float64Array(count);
  let j = 0;
  for (let i = 0; i < count; i++) {
    const target = i * ds;
    while (cum[j + 1] < target) j++;
    const a = dense[j], b = dense[(j + 1) % m], t = (target - cum[j]) / Math.max(1e-9, cum[j + 1] - cum[j]);
    x[i] = a[0] + (b[0] - a[0]) * t; z[i] = a[1] + (b[1] - a[1]) * t;
  }
  const tx = new Float64Array(count), tz = new Float64Array(count), k = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = (i - 1 + count) % count, b = (i + 1) % count;
    const dx = x[b] - x[a], dz = z[b] - z[a], len = Math.hypot(dx, dz) || 1;
    tx[i] = dx / len; tz[i] = dz / len;
  }
  for (let i = 0; i < count; i++) {
    const a = (i - 1 + count) % count, b = (i + 1) % count;
    // Signed curvature: positive bends to the right of travel (clockwise from above).
    const cross = tx[a] * tz[b] - tz[a] * tx[b];
    k[i] = Math.asin(Math.max(-1, Math.min(1, cross))) / (2 * ds);
  }
  return { x, z, tx, tz, k, count, ds, length: total };
}

export function createFrame(samples) {
  const { x, z, tx, tz, k, count, ds, length } = samples;
  const wrap = s => ((s % length) + length) % length;
  const delta = (a, b) => { let d = wrap(a - b); if (d > length / 2) d -= length; return d; };
  // Interpolated centre, tangent and curvature at arc length s.
  function at(s, out = {}) {
    s = wrap(s);
    const f = s / ds, i = Math.floor(f) % count, j = (i + 1) % count, t = f - Math.floor(f);
    out.x = x[i] + (x[j] - x[i]) * t; out.z = z[i] + (z[j] - z[i]) * t;
    let ux = tx[i] + (tx[j] - tx[i]) * t, uz = tz[i] + (tz[j] - tz[i]) * t;
    const len = Math.hypot(ux, uz) || 1; ux /= len; uz /= len;
    out.tx = ux; out.tz = uz; out.nx = -uz; out.nz = ux; // n: right of travel direction
    out.k = k[i] + (k[j] - k[i]) * t;
    out.heading = Math.atan2(ux, -uz);
    return out;
  }
  const tmp = {};
  function toWorld(s, d, out = {}) {
    at(s, tmp);
    out.x = tmp.x + tmp.nx * d; out.z = tmp.z + tmp.nz * d;
    return out;
  }
  // Nearest point on the polyline. With a hint, searches +-window metres.
  function project(px, pz, hint, window = 160, out = {}) {
    let best = Infinity, bi = 0, bt = 0;
    const scan = (i0, i1, stride) => {
      for (let n = i0; n <= i1; n += stride) {
        const i = ((n % count) + count) % count, j = (i + 1) % count;
        const ax = x[i], az = z[i], bx = x[j] - ax, bz = z[j] - az;
        const t = Math.max(0, Math.min(1, ((px - ax) * bx + (pz - az) * bz) / (bx * bx + bz * bz)));
        const dx = px - ax - bx * t, dz = pz - az - bz * t, d2 = dx * dx + dz * dz;
        if (d2 < best) { best = d2; bi = i; bt = t; }
      }
    };
    if (hint === undefined || hint === null) {
      scan(0, count - 1, 8);
      const c = bi; best = Infinity; scan(c - 16, c + 16, 1);
    } else {
      const c = Math.floor(wrap(hint) / ds), w = Math.ceil(window / ds);
      scan(c - w, c + w, 1);
    }
    const s = wrap((bi + bt) * ds);
    at(s, tmp);
    out.s = s; out.d = (px - tmp.x) * tmp.nx + (pz - tmp.z) * tmp.nz; out.dist = Math.sqrt(best);
    return out;
  }
  return { at, toWorld, project, wrap, delta, length, count, ds, samples };
}
