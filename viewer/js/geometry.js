// Pixel2Pixel — screen geometry in metres (pure: no three.js). Used by the 3D stage (meshes) and by the 2D renderer
// (test animations in stage space: a scan crossing the stage sees each screen where it really is, motorised or not).
import * as M from './model.js';

const D2R = Math.PI / 180;

/**
 * Profile of a bent strip: cabinets of lengths L[i] (m) joined with angles A[i] (deg, + = concave / towards the front).
 * Walks along "a" with front "f", normalises the chord onto the a axis and centres on half the arc length.
 * Returns stations { a, f, na, nf } at every cut.
 */
export function bentProfile(L, A) {
  const n = L.length;
  const heads = [0];
  for (let i = 1; i < n; i++) heads.push(heads[i - 1] + ((A[i - 1] || 0) * D2R));
  const pts = [[0, 0]];
  for (let i = 0; i < n; i++) pts.push([pts[i][0] + L[i] * Math.cos(heads[i]), pts[i][1] + L[i] * Math.sin(heads[i])]);
  const chi = Math.atan2(pts[n][1], pts[n][0]);
  const c = Math.cos(-chi), sn = Math.sin(-chi);
  const rp = pts.map(([a, f]) => [a * c - f * sn, a * sn + f * c]);
  const hs = heads.map((h) => h - chi);
  const total = L.reduce((x, y) => x + y, 0), half = total / 2;
  let acc = 0, mid = [0, 0];
  for (let i = 0; i < n; i++) {
    if (acc + L[i] >= half - 1e-9) { const k = L[i] ? (half - acc) / L[i] : 0; mid = [rp[i][0] + (rp[i + 1][0] - rp[i][0]) * k, rp[i][1] + (rp[i + 1][1] - rp[i][1]) * k]; break; }
    acc += L[i];
  }
  return rp.map(([a, f], i) => {
    const h0 = hs[Math.max(0, i - 1)], h1 = hs[Math.min(n - 1, i)];
    const hm = i === 0 ? h1 : i === n ? h0 : (h0 + h1) / 2;
    return { a: a - mid[0], f: f - mid[1], na: -Math.sin(hm), nf: Math.cos(hm) };
  });
}

/** Joint angles per column (h) / row (v): explicit list (mode 'joints') or uniform curve ('h' / 'v' + curveDeg). */
function jointAngles(s, axis, count) {
  const sg = s.stage || {};
  if (sg.curve === 'joints') { const arr = (axis === 'h' ? sg.jh : sg.jv) || []; return Array.from({ length: count }, (_, i) => +arr[i] || 0); }
  if (sg.curve === axis && Math.abs(sg.curveDeg || 0) > 1e-4) return Array.from({ length: count }, () => +sg.curveDeg);
  return Array.from({ length: count }, () => 0);
}

/**
 * Unified screen geometry: horizontal profile (joints / uniform / rail) swept with the vertical profile (joints / uniform).
 * One facet per cabinet; rails add stations where they bend. Rail geometry is in rail space with absolute Y.
 */
export function surfaceGeometry(p, s, rail = null) {
  const m = M.surfaceMeters(p, s);
  const { xc, yc } = M.jointCuts(p, s);
  // ---- horizontal stations { x, z, nx, nz, u }
  let H;
  if (rail) {
    const rb = M.railBuild(rail);
    const d0 = +s.stage.railOffset || 0;
    const ds = xc.map((v) => d0 + v * m.mx);
    ds.push(...rb.bends(d0, d0 + m.w));
    const uniq = [...new Set(ds.map((v) => Math.round(v * 1e5) / 1e5))].sort((a, b) => a - b);
    H = uniq.map((d) => { const q = rb.at(d); return { x: q.x, z: q.z, nx: -Math.sin(q.th), nz: Math.cos(q.th), u: (d - d0) / m.w }; });
    if (s.stage.railFlip) H = H.reverse().map((q) => ({ ...q, nx: -q.nx, nz: -q.nz, u: 1 - q.u }));
  } else {
    const A = jointAngles(s, 'h', xc.length - 2);
    const bent = A.some((a) => a);
    const cuts = bent ? xc : [0, s.w];
    const L = cuts.slice(1).map((v, i) => (v - cuts[i]) * m.mx);
    H = bentProfile(L, bent ? A : []).map((q, i) => ({ x: q.a, z: q.f, nx: q.na, nz: q.nf, u: cuts[i] / s.w }));
  }
  // ---- vertical stations { y, f, ny, nf, v } (top -> bottom)
  const AV = jointAngles(s, 'v', yc.length - 2);
  const vb = AV.some((a) => a);
  const ycut = vb ? yc : [0, s.h];
  const LV = ycut.slice(1).map((v, i) => (v - ycut[i]) * m.my);
  const yOff = rail ? (+s.stage.y || 0) : 0;
  const V = bentProfile(LV, vb ? AV : []).map((q, j) => ({ y: yOff - q.a, f: q.f, ny: -q.na, nf: q.nf, v: 1 - ycut[j] / s.h }));
  // ---- grid
  const nh = H.length, nv = V.length;
  const pos = [], uv = [], nrm = [];
  const up = !!(rail && s.stage.upside);          // hung upside down on the rail: pixel (0,0) bottom-right seen from the front
  for (const hq of H) for (const vq of V) {
    pos.push(hq.x + hq.nx * vq.f, vq.y, hq.z + hq.nz * vq.f);
    uv.push(up ? 1 - hq.u : hq.u, up ? 1 - vq.v : vq.v);
    const nx = hq.nx * vq.nf, ny = vq.ny, nz = hq.nz * vq.nf, l = Math.hypot(nx, ny, nz) || 1;
    nrm.push(nx / l, ny / l, nz / l);
  }
  const I = (i, j) => i * nv + j;
  const index = [];
  for (let i = 0; i < nh - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const A0 = I(i, j), B0 = I(i + 1, j), C0 = I(i, j + 1), D0 = I(i + 1, j + 1);
    index.push(A0, C0, B0, B0, C0, D0);
  }
  // ---- cabinet shell: back grid + 4 sides
  const depth = 0.085;
  const nF = nh * nv;
  const shell = [...pos];
  for (let k = 0; k < nF; k++) shell.push(pos[k * 3] - nrm[k * 3] * depth, pos[k * 3 + 1] - nrm[k * 3 + 1] * depth, pos[k * 3 + 2] - nrm[k * 3 + 2] * depth);
  const shellIdx = [];
  const Bk = (i, j) => nF + I(i, j);
  for (let i = 0; i < nh - 1; i++) for (let j = 0; j < nv - 1; j++) shellIdx.push(Bk(i, j), Bk(i + 1, j), Bk(i, j + 1), Bk(i + 1, j), Bk(i + 1, j + 1), Bk(i, j + 1));
  const side = (a, b) => shellIdx.push(a, nF + a, b, nF + a, nF + b, b);
  for (let i = 0; i < nh - 1; i++) { side(I(i, 0), I(i + 1, 0)); side(I(i, nv - 1), I(i + 1, nv - 1)); }
  for (let j = 0; j < nv - 1; j++) { side(I(0, j), I(0, j + 1)); side(I(nh - 1, j), I(nh - 1, j + 1)); }
  // ---- outline (border loop)
  const loop = [];
  for (let i = 0; i < nh; i++) loop.push(I(i, nv - 1));
  for (let j = nv - 1; j >= 0; j--) loop.push(I(nh - 1, j));
  for (let i = nh - 1; i >= 0; i--) loop.push(I(i, 0));
  for (let j = 0; j < nv; j++) loop.push(I(0, j));
  const outline = [];
  for (const k of loop) outline.push(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]);
  return { pos, uv, index, outline, shell, shellIdx, meters: m, facets: (nh - 1) * (nv - 1) };
}
export const screenGeometry = (p, s) => surfaceGeometry(p, s, null);
export const railGeometry = (p, s, rail) => surfaceGeometry(p, s, rail);

/** Rotation matrix (row-major 3×3) of Euler angles in degrees, order YXZ (yaw, tilt, roll) as in the 3D stage. */
function rotYXZ(rx, ry, rz) {
  const a = rx * D2R, b = ry * D2R, c = rz * D2R;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  // R = Ry · Rx · Rz
  return [
    cb * cc + sb * sa * sc, -cb * sc + sb * sa * cc, sb * ca,
    ca * sc, ca * cc, -sa,
    -sb * cc + cb * sa * sc, sb * sc + cb * sa * cc, cb * ca
  ];
}
/**
 * Screen in world space for the 2D renderer: facets { x0, y0, x1, y1 (pixels), p00, p10, p01 (world corners: top-left,
 * top-right, bottom-left of the facet) }. Same placement as the 3D stage (rail: rail position + yaw; free: x y z + YXZ).
 * Screens mapped on a 3D model mesh use their placement as a flat screen (approximation).
 */
export function surfaceWorld(p, s) {
  const st = s.stage || {};
  const rail = st.rail ? ((p.stage && p.stage.rails) || []).find((r) => r.id === st.rail) : null;
  if (st.rail && !rail) return null;
  const g = surfaceGeometry(p, s, rail);
  let R, T;
  if (rail) { R = rotYXZ(0, +rail.ry || 0, 0); T = [+rail.x || 0, 0, +rail.z || 0]; }
  else { R = rotYXZ(+st.rx || 0, +st.ry || 0, +st.rz || 0); T = [+st.x || 0, +st.y || 0, +st.z || 0]; }
  const W = (k) => { const x = g.pos[k * 3], y = g.pos[k * 3 + 1], z = g.pos[k * 3 + 2];
    return [R[0] * x + R[1] * y + R[2] * z + T[0], R[3] * x + R[4] * y + R[5] * z + T[1], R[6] * x + R[7] * y + R[8] * z + T[2]]; };
  // grid: stations H (columns) × V (rows); vertex (i, j) = i * nv + j; uv: u →, v ↑ (upside-down rails flip both)
  const n = g.pos.length / 3;
  let nv = 1; while (nv < n && Math.abs(g.uv[nv * 2] - g.uv[0]) < 1e-9) nv++;
  const nh = n / nv;
  const px = (k) => [g.uv[k * 2] * s.w, (1 - g.uv[k * 2 + 1]) * s.h];
  const facets = [];
  for (let i = 0; i < nh - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const ks = [i * nv + j, (i + 1) * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1];
    const P = ks.map(px), Wp = ks.map(W);
    // order the corners as top-left / top-right / bottom-left in pixel space (handles flipped / upside-down screens)
    const xs = P.map((q) => q[0]), ys = P.map((q) => q[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const near = (x, y) => { let best = 0, bd = Infinity; P.forEach((q, k) => { const d = Math.abs(q[0] - x) + Math.abs(q[1] - y); if (d < bd) { bd = d; best = k; } }); return Wp[best]; };
    if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) continue;
    facets.push({ x0, y0, x1, y1, p00: near(x0, y0), p10: near(x1, y0), p01: near(x0, y1) });
  }
  return { facets };
}

/**
 * World point and outward normal of a screen at (u, v): u 0 → 1 across its pixels (left → right as mapped), v 0 → 1
 * bottom → top. Works for flat, bent (joints / uniform) and rail screens (360° cylinders included). The normal points to
 * the front (where the image is seen); null for an unknown rail.
 */
export function surfaceFrame(p, s, u, v = 0.5) {
  const st = s.stage || {};
  const rail = st.rail ? ((p.stage && p.stage.rails) || []).find((r) => r.id === st.rail) : null;
  if (st.rail && !rail) return null;
  const g = surfaceGeometry(p, s, rail);
  const n = g.pos.length / 3;
  let nv = 1; while (nv < n && Math.abs(g.uv[nv * 2] - g.uv[0]) < 1e-9) nv++;
  const nh = n / nv;
  // vertex normal: cross of the local u and v directions (facet tangents), oriented like the front of a flat screen
  const P = (k) => [g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2]];
  const U = (k) => g.uv[k * 2], V = (k) => g.uv[k * 2 + 1];
  const seg = (vals, x) => { for (let i = 0; i < vals.length - 1; i++) { const a = vals[i], b = vals[i + 1]; if ((x >= Math.min(a, b) - 1e-9 && x <= Math.max(a, b) + 1e-9) && Math.abs(b - a) > 1e-12) return [i, (x - a) / (b - a)]; } return x <= Math.min(vals[0], vals[vals.length - 1]) ? (vals[0] < vals[vals.length - 1] ? [0, 0] : [vals.length - 2, 1]) : (vals[0] < vals[vals.length - 1] ? [vals.length - 2, 1] : [0, 0]); };
  const lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
  const [i, ku] = seg(Array.from({ length: nh }, (_, q) => U(q * nv)), u);
  const [j, kv] = seg(Array.from({ length: nv }, (_, q) => V(i * nv + q)), v);
  const at = (ii, jj) => P(ii * nv + jj);
  const top = lerp(at(i, j), at(i + 1, j), ku), bot = lerp(at(i, j + 1), at(i + 1, j + 1), ku);
  const pt = lerp(top, bot, kv);
  // tangents: along u (towards growing u) and along v (towards growing v)
  const du = U((i + 1) * nv) - U(i * nv) >= 0 ? 1 : -1, dvs = V(i * nv + j + 1) - V(i * nv + j) >= 0 ? 1 : -1;
  const tu = lerp(at(i + 1, j), at(i, j), 0).map((x, q) => (x - at(i, j)[q]) * du);
  const tv = at(i, j + 1).map((x, q) => (x - at(i, j)[q]) * dvs);
  // front normal = tu × tv (right × up, as a flat screen: cross([1,0,0],[0,1,0]) = +z)
  let nn = [tu[1] * tv[2] - tu[2] * tv[1], tu[2] * tv[0] - tu[0] * tv[2], tu[0] * tv[1] - tu[1] * tv[0]];
  const l = Math.hypot(...nn) || 1; nn = nn.map((x) => x / l);
  let R, T;
  if (rail) { R = rotYXZ(0, +rail.ry || 0, 0); T = [+rail.x || 0, 0, +rail.z || 0]; }
  else { R = rotYXZ(+st.rx || 0, +st.ry || 0, +st.rz || 0); T = [+st.x || 0, +st.y || 0, +st.z || 0]; }
  const rot = (x) => [R[0] * x[0] + R[1] * x[1] + R[2] * x[2], R[3] * x[0] + R[4] * x[1] + R[5] * x[2], R[6] * x[0] + R[7] * x[1] + R[8] * x[2]];
  const w = rot(pt);
  return { P: [w[0] + T[0], w[1] + T[1], w[2] + T[2]], N: rot(nn) };
}
/** Screen bent around a vertical axis (rail, uniform 'h' curve or column joints): flat blend placement does not apply. */
export function isCurvedH(s) {
  const st = (s && s.stage) || {};
  if (st.rail) return true;
  if (st.curve === 'h' && Math.abs(+st.curveDeg || 0) > 1e-4) return true;
  if (st.curve === 'joints' && (st.jh || []).some((a) => Math.abs(+a || 0) > 1e-4)) return true;
  return false;
}

/**
 * v1.50.321 — 3D placement of one piece of a bent screen (« plusieurs modèles » / Séparer): the piece keeps its place
 * on the curve instead of being laid on the flat plane of the original. box = piece rectangle in the original screen
 * (LED px). Returns { x, y, z, rx, ry, rz, jh, jv } (joint angles cut to the piece's cabinets) or null (flat screen,
 * screen on a rail, cut off the cabinet grid).
 */
export function pieceStage(p, s0, box) {
  const st = s0.stage || {};
  if (!st.placed || st.rail || st.curve !== 'joints' || !isCurvedH(s0) && !(st.jv || []).some((a) => Math.abs(+a || 0) > 1e-4)) return null;
  const ti = M.tileInfo(s0);
  if (!(ti.tw > 0 && ti.th > 0) || box.x % ti.tw || box.w % ti.tw || box.y % ti.th || box.h % ti.th) return null;
  const c0 = box.x / ti.tw, nc = box.w / ti.tw, r0 = box.y / ti.th, nr = box.h / ti.th;
  const cut = (arr, from, n) => Array.from({ length: Math.max(0, n - 1) }, (_, i) => +((arr || [])[from + i]) || 0);
  const W = s0.w, H = s0.h;
  const F = (px, py) => surfaceFrame(p, s0, px / W, 1 - py / H);
  const um = box.x + box.w / 2, vm = box.y + box.h / 2;
  const c = F(um, vm), L = F(box.x, vm), Rr = F(box.x + box.w, vm), T = F(um, box.y), B = F(um, box.y + box.h);
  if (!c || !L || !Rr || !T || !B) return null;
  const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const nrm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const x = nrm(sub(Rr.P, L.P));
  let y = sub(T.P, B.P); y = nrm(sub(y, x.map((v) => v * dot(x, y))));
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  const e = M.stageEuler([[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]);
  const r3 = (v) => { const q = Math.round(v * 1000) / 1000; return q === 0 ? 0 : q; };
  return { x: r3(c.P[0]), y: r3(c.P[1]), z: r3(c.P[2]), rx: e.rx, ry: e.ry, rz: e.rz, jh: cut(st.jh, c0, nc), jv: cut(st.jv, r0, nr) };
}
