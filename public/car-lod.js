// Load-time level of detail for the supplied BMW: removes hidden parts and
// simplifies dense meshes (tyre tread, rims, grilles) by vertex clustering.
// Seams are preserved because normals and UVs are part of the cluster key.
import * as THREE from './assets/three.module.js';

export function clusterGeometry(geometry, cell, normalSteps = 3, uvSteps = 48, useUv = true) {
  const pos = geometry.attributes.position, nor = geometry.attributes.normal, uv = geometry.attributes.uv;
  const n = pos.count, remap = new Uint32Array(n), keep = [], map = new Map();
  const inv = 1 / cell;
  for (let i = 0; i < n; i++) {
    let key = Math.round(pos.getX(i) * inv) + ',' + Math.round(pos.getY(i) * inv) + ',' + Math.round(pos.getZ(i) * inv);
    if (nor && normalSteps > 0) key += '|' + Math.round(nor.getX(i) * normalSteps) + ',' + Math.round(nor.getY(i) * normalSteps) + ',' + Math.round(nor.getZ(i) * normalSteps);
    if (uv && useUv) key += '|' + Math.round(uv.getX(i) * uvSteps) + ',' + Math.round(uv.getY(i) * uvSteps);
    let id = map.get(key);
    if (id === undefined) { id = keep.length; map.set(key, id); keep.push(i); }
    remap[i] = id;
  }
  const src = geometry.index ? geometry.index.array : null, count = src ? src.length : n;
  const tris = [];
  for (let t = 0; t < count; t += 3) {
    const a = remap[src ? src[t] : t], b = remap[src ? src[t + 1] : t + 1], c = remap[src ? src[t + 2] : t + 2];
    if (a !== b && b !== c && a !== c) tris.push(a, b, c);
  }
  const out = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(geometry.attributes)) {
    const size = attr.itemSize, arr = new Float32Array(keep.length * size);
    for (let j = 0; j < keep.length; j++) for (let k = 0; k < size; k++) arr[j * size + k] = attr.getComponent(keep[j], k);
    out.setAttribute(name, new THREE.BufferAttribute(arr, size, false));
  }
  out.setIndex(keep.length > 65535 ? new THREE.Uint32BufferAttribute(tris, 1) : new THREE.Uint16BufferAttribute(tris, 1));
  for (const g of geometry.groups) out.addGroup(g.start, g.count, g.materialIndex);
  return out;
}

// cell: clustering size in model units at the model's final scale (metres).
export function simplifyBMW(model, { cell = .006, dropInterior = false, aggressive = false } = {}) {
  model.updateMatrixWorld(true);
  const remove = [];
  let before = 0, after = 0; const stats = [];
  const worldScale = new THREE.Vector3();
  model.traverse(o => {
    if (!o.isMesh) return;
    const names = (Array.isArray(o.material) ? o.material : [o.material]).map(m => m.name || '').join(' ');
    const tri = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    before += tri;
    if (/EngineA/.test(names) || (dropInterior && /InteriorA/.test(names))) { remove.push(o); return; }
    if (tri < 2500 || /glass|Paint|Coloured|LightA/.test(names)) { after += tri; if (tri >= 2500) stats.push([names.slice(-28), tri, tri, 0]); return; }
    o.getWorldScale(worldScale);
    const local = cell / Math.max(1e-6, (Math.abs(worldScale.x) + Math.abs(worldScale.y) + Math.abs(worldScale.z)) / 3);
    // Wheels (tyre tread, rim, brake disc) are dense and nearly untextured.
    const wheel = /^(Material\.00[12]|main|disk\.001)$/.test(names);
    let g;
    if (wheel && aggressive) { g = clusterGeometry(o.geometry, local * 1.8, 0, 0, false); g.computeVertexNormals(); }
    else g = wheel ? clusterGeometry(o.geometry, local * 1.6, 2, 0, false) : clusterGeometry(o.geometry, local);
    g.computeBoundingSphere(); g.computeBoundingBox();
    o.geometry.dispose(); o.geometry = g;
    after += g.index.count / 3; stats.push([names.slice(-28), tri, g.index.count / 3, +local.toFixed(5)]);
  });
  for (const o of remove) o.removeFromParent();
  return { before, after, stats };
}
