// Pixel2Pixel — fast display of heavy 3D models. A SketchUp / Collada venue holds thousands of meshes (seats, trusses,
// fixtures): drawn one by one they cost one draw call each, every frame — the stage crawled as soon as anything moved
// (a test animation). The display proxy groups them:
//   - meshes sharing geometry + material (instances of a component) -> one InstancedMesh;
//   - the remaining single meshes -> merged by material (geometry baked in model space, chunks of ≤ 1.5 M vertices).
// The original meshes stay in place (hidden from rendering) for picking, mapping, hidden elements and exports.
import * as THREE from '../vendor/three/three.module.js';
import { mergeGeometries } from '../vendor/three/addons/BufferGeometryUtils.js';

const MAX_VERTS = 1500000;
// v1.50.311: light display of a very heavy model (a venue with 400 tables of 50 000 triangles each = 22 M triangles a
// frame, the app froze): above TRI_BUDGET, the components repeated many times are drawn with a simplified geometry
// (vertex clustering, display only — picking, mapping and exports keep the original).
const TRI_BUDGET = 2000000, MIN_TRIS = 160;
const trisOf = (g) => (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3;
/** Vertex clustering of one geometry down to about `target` triangles (positions only, normals recomputed). */
export function decimate(geo, target) {
  const pa = geo.attributes.position, idx = geo.index, n = idx ? idx.count : pa.count;
  if (!pa || n < 9) return null;
  geo.computeBoundingBox();
  const bb = geo.boundingBox, sx = bb.max.x - bb.min.x, sy = bb.max.y - bb.min.y, sz = bb.max.z - bb.min.z, L = Math.max(sx, sy, sz) || 1;
  const at = (k) => (idx ? idx.getX(k) : k);
  const pass = (R) => {
    const cs = L / R, nx = Math.ceil(sx / cs) + 2, ny = Math.ceil(sy / cs) + 2;
    const cell = new Map(), acc = [], map = new Int32Array(pa.count).fill(-1), out = [], seen = new Set();
    const id = (v) => {
      if (map[v] >= 0) return map[v];
      const x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v);
      const key = Math.floor((x - bb.min.x) / cs) + nx * (Math.floor((y - bb.min.y) / cs) + ny * Math.floor((z - bb.min.z) / cs));
      let c = cell.get(key); if (c === undefined) { c = acc.length / 4; cell.set(key, c); acc.push(0, 0, 0, 0); }
      acc[c * 4] += x; acc[c * 4 + 1] += y; acc[c * 4 + 2] += z; acc[c * 4 + 3]++;
      map[v] = c; return c;
    };
    for (let k = 0; k + 2 < n; k += 3) {
      const a = id(at(k)), b = id(at(k + 1)), c = id(at(k + 2));
      if (a === b || b === c || a === c) continue;
      const lo = Math.min(a, b, c), hi = Math.max(a, b, c), key = lo + ',' + (a + b + c - lo - hi) + ',' + hi;
      if (seen.has(key)) continue; seen.add(key); out.push(a, b, c);
    }
    return { acc, out };
  };
  let lo = 4, hi = 256, best = null;
  for (let it = 0; it < 8 && hi - lo > 2; it++) {
    const mid = Math.round(Math.sqrt(lo * hi)), r = pass(mid);
    if (r.out.length / 3 <= target) { best = r; lo = mid; } else hi = mid;
  }
  if (!best) best = pass(lo);
  if (!best.out.length || best.out.length / 3 >= trisOf(geo) * 0.9) return null;
  const vn = best.acc.length / 4, P = new Float32Array(vn * 3);
  for (let i = 0; i < vn; i++) { const w = best.acc[i * 4 + 3]; P[i * 3] = best.acc[i * 4] / w; P[i * 3 + 1] = best.acc[i * 4 + 1] / w; P[i * 3 + 2] = best.acc[i * 4 + 2] / w; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setIndex(new THREE.BufferAttribute(vn > 65535 ? new Uint32Array(best.out) : new Uint16Array(best.out), 1));
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}
const matKey = (m) => (Array.isArray(m) ? m.map((x) => x.uuid).join('+') : m.uuid);
const attrSig = (g) => Object.keys(g.attributes).sort().map((k) => { const a = g.attributes[k]; return `${k}:${a.itemSize}:${a.normalized ? 1 : 0}:${a.array.constructor.name}:${a.isInterleavedBufferAttribute ? 'i' : ''}`; }).join(',') + (g.index ? '|ix' : '|nx') + (Object.keys(g.morphAttributes || {}).length ? '|morph' : '');

/**
 * Builds the display proxy of a loaded model. holder: the model's transform group; meshes: its meshes;
 * shown(mesh) -> bool (hidden elements, mapped meshes…). Returns { group, owned: geometries to dispose, calls, source }.
 */
export function buildProxy(holder, meshes, shown, opts = {}) {
  holder.updateMatrixWorld(true);
  const inv = holder.matrixWorld.clone().invert();
  const group = new THREE.Group(); group.name = 'p2p-proxy';
  const owned = [];
  const byKey = new Map();
  let source = 0;
  for (const m of meshes) {
    if (!m.geometry || !m.material || !shown(m)) continue;
    source++;
    const k = m.geometry.uuid + '|' + matKey(m.material);
    let l = byKey.get(k); if (!l) byKey.set(k, l = []);
    l.push(m);
  }
  // triangles drawn: when above the budget (light display), the repeated components get a lighter geometry
  let total = 0, inst = 0; const lite = new Map();
  for (const l of byKey.values()) { const tt = trisOf(l[0].geometry) * l.length; total += tt; if (l.length >= 2) inst += tt; }
  if (opts.decimate && total > TRI_BUDGET && inst > 0) {
    const r = Math.max(0.02, (TRI_BUDGET - (total - inst)) / inst);
    for (const [k, l] of byKey) {
      const g0 = l[0].geometry, tg = trisOf(g0);
      if (l.length < 2 || tg <= MIN_TRIS || tg * l.length < 40000 || g0.groups.length > 1 || Array.isArray(l[0].material) || Object.keys(g0.morphAttributes || {}).length) continue;
      try { const g = decimate(g0, Math.max(MIN_TRIS, Math.round(tg * r))); if (g) { lite.set(k, g); owned.push(g); } } catch (_) { /* keep the original */ }
    }
  }
  let drawn = 0;
  const singles = new Map();
  for (const [key, l] of byKey) {
    const m0 = l[0];
    if (l.length >= 2) {
      const gl = lite.get(key) || m0.geometry; drawn += trisOf(gl) * l.length;
      const im = new THREE.InstancedMesh(gl, m0.material, l.length);
      const rel = new THREE.Matrix4();
      l.forEach((m, i) => { rel.multiplyMatrices(inv, m.matrixWorld); im.setMatrixAt(i, rel); });
      im.instanceMatrix.needsUpdate = true;
      im.computeBoundingSphere(); im.computeBoundingBox();
      group.add(im);
      continue;
    }
    drawn += trisOf(m0.geometry);
    // single mesh: merge candidates (one material, same attribute layout)
    if (Array.isArray(m0.material) || m0.geometry.groups.length > 1) { group.add(placed(m0, inv)); continue; }
    const k = matKey(m0.material) + '#' + attrSig(m0.geometry);
    let s = singles.get(k); if (!s) singles.set(k, s = []);
    s.push(m0);
  }
  for (const list of singles.values()) {
    if (list.length === 1) { group.add(placed(list[0], inv)); continue; }
    let chunk = [], verts = 0;
    const flush = () => {
      if (!chunk.length) return;
      if (chunk.length === 1) { group.add(placed(chunk[0], inv)); chunk = []; verts = 0; return; }
      const rel = new THREE.Matrix4();
      const geos = chunk.map((m) => { const g = m.geometry.clone(); g.applyMatrix4(rel.multiplyMatrices(inv, m.matrixWorld)); return g; });
      const merged = mergeGeometries(geos, false);
      geos.forEach((g) => g.dispose());
      if (merged) { merged.computeBoundingSphere(); owned.push(merged); group.add(new THREE.Mesh(merged, chunk[0].material)); }
      else for (const m of chunk) group.add(placed(m, inv));
      chunk = []; verts = 0;
    };
    for (const m of list) {
      const n = m.geometry.attributes.position ? m.geometry.attributes.position.count : 0;
      if (verts + n > MAX_VERTS) flush();
      chunk.push(m); verts += n;
    }
    flush();
  }
  return { group, owned, calls: group.children.length, source, tris: Math.round(total), drawn: Math.round(drawn), lite: lite.size };
}

/** A mesh drawn as is, at its place in model space (shares geometry and material). */
function placed(m, inv) {
  const o = new THREE.Mesh(m.geometry, m.material);
  o.matrixAutoUpdate = false;
  o.matrix.multiplyMatrices(inv, m.matrixWorld);
  return o;
}

/** Releases a proxy (merged geometries only: the others belong to the model). */
export function disposeProxy(p) {
  if (!p) return;
  if (p.group.parent) p.group.parent.remove(p.group);
  for (const g of p.owned) g.dispose();
  for (const c of p.group.children) if (c.isInstancedMesh) c.dispose();
}
