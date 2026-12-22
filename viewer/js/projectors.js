// Pixel2Pixel — video projectors: library, optics and the multi-projector blend planner.
// Pure maths (no three.js): the 3D view, the inspector and the wizard share these functions.
//
// Optics conventions
//   throw ratio tr = distance / image width (perpendicular, at the image plane)
//   lens shift shiftH / shiftV (stored) = image centre offset in % of the FULL image width / height (+ = right / up),
//     in the projector's own frame (lens mount). Manufacturers differ: Panasonic / Epson express shift against the full
//     image (100 % = one image), Barco against half the image ("100 % shift = centre moved by half the screen size").
//     The library and the inspector convert: shiftConv 'full' | 'half' only changes how values are entered / shown.
//   a projector looks along its local −Z (Euler YXZ like screens): same rotation as a screen = facing it
import * as M from './model.js';
import * as LIB from './projlib.js';

/**
 * Library = projector models + a shared lens catalogue (one lens fits several models of a brand). Each model lists its
 * lenses with the throw ratios published FOR THAT MODEL; joined here into model.lenses = [{ id, name, partNos, trMin,
 * trMax, shiftV, shiftH, … }]. Older single-list libraries (PROJECTOR_LIBRARY) are still accepted.
 */
function buildLibrary(models = LIB.PROJECTOR_MODELS, catalog = LIB.LENS_CATALOG) {
  if (!models) return LIB.PROJECTOR_LIBRARY || [];
  const cat = new Map((catalog || []).map((l) => [l.id, l]));
  return models.map((m) => ({
    ...m,
    lenses: (m.lenses || []).map((r) => {
      const l = cat.get(r.lens) || {};
      const o = { id: r.lens, name: l.name || r.lens, partNos: l.partNos || [], family: l.family || '', fixed: !!l.fixed, notes: l.notes || '', aliases: l.aliases || [],
        trMin: +r.trMin, trMax: r.trMax != null ? +r.trMax : +r.trMin };
      if (Array.isArray(r.shiftV)) o.shiftV = r.shiftV;
      if (Array.isArray(r.shiftH)) o.shiftH = r.shiftH;
      return o;
    })
  }));
}
export const PROJECTOR_LIBRARY = buildLibrary();
export const LENS_CATALOG = (LIB.LENS_CATALOG || []).slice();
const finishLibrary = () => { for (const m of PROJECTOR_LIBRARY) m.shiftConv = m.shiftConv || (m.brand === 'Barco' ? 'half' : 'full'); };
let dbSource = null;
/**
 * Replace the projector / lens library in place (every importer keeps the same arrays) by the shared database
 * { models, lenses } in the stored format (models[].lenses = [{ lens, trMin, trMax, shiftV?, shiftH? }]); null = built-in.
 */
export function setDatabase(db) {
  const ok = db && Array.isArray(db.models) && db.models.length && Array.isArray(db.lenses);
  const lib = ok ? buildLibrary(db.models, db.lenses) : buildLibrary();
  PROJECTOR_LIBRARY.length = 0; PROJECTOR_LIBRARY.push(...lib);
  LENS_CATALOG.length = 0; LENS_CATALOG.push(...(ok ? db.lenses : LIB.LENS_CATALOG || []));
  dbSource = ok ? db : null;
  finishLibrary();
}
export const databaseActive = () => !!dbSource;
/** Built-in data in the stored format (template of the shared workbook, fallback of a missing tab). */
export const builtInProjectors = () => ({ models: LIB.PROJECTOR_MODELS || [], lenses: LIB.LENS_CATALOG || [] });
// manufacturer shift convention (Barco: % of half the image, documented in its manuals; others: % of the full image)
finishLibrary();   // null in the data = not stated by the maker: Barco half, others full (flagged in notes)
export const shiftConvOf = (pj) => pj.shiftConv || 'full';
export const shiftShow = (v, conv) => (conv === 'half' ? v * 2 : v);
export const shiftStore = (v, conv) => (conv === 'half' ? v / 2 : v);
const convRange = (r, conv) => (Array.isArray(r) ? (conv === 'half' ? [r[0] / 2, r[1] / 2] : [r[0], r[1]]) : null);
/** Shift ranges (stored convention) of a lens on a model; generic ±50 % V / ±30 % H when the maker publishes none. */
export function shiftRanges(lib, lens) {
  const conv = lib ? lib.shiftConv : 'full';
  return { V: convRange(lens && lens.shiftV, conv) || convRange(lib && lib.shiftV, conv) || [-50, 50], H: convRange(lens && lens.shiftH, conv) || convRange(lib && lib.shiftH, conv) || [-30, 30],
    published: !!((lens && (lens.shiftV || lens.shiftH)) || (lib && (lib.shiftV || lib.shiftH))), conv };
}
/** Zoom position in % of the lens range (0 = widest = shortest throw). */
export const zoomPct = (pj) => (pj.trMax > pj.trMin ? (pj.tr - pj.trMin) / (pj.trMax - pj.trMin) * 100 : 0);
export const libModel = (id) => (id ? PROJECTOR_LIBRARY.find((m) => m.id === id || (m.aliases || []).includes(id)) || null : null);
export const libLens = (model, id) => (id ? (model && model.lenses || []).find((l) => l.id === id || (l.aliases || []).includes(id)) || null : null);

/** Local axes of a projector: right, up, fwd (viewing direction, = −local Z). */
export function projAxes(pj) {
  const a = M.stageAxes(pj);
  const r = a.right, u = a.up;
  const z = [r[1] * u[2] - r[2] * u[1], r[2] * u[0] - r[0] * u[2], r[0] * u[1] - r[1] * u[0]];
  return { right: r, up: u, fwd: [-z[0], -z[1], -z[2]], back: z };
}

// ---- side of the screen (front / rear projection) and orientation square to a screen
// Euler angles are YXZ (R = Ry · Rx · Rz), the convention of M.stageAxes and of the 3D view.
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
function matYXZ(rx, ry, rz) {
  const cx = Math.cos(rx * D2R), sx = Math.sin(rx * D2R), cy = Math.cos(ry * D2R), sy = Math.sin(ry * D2R), cz = Math.cos(rz * D2R), sz = Math.sin(rz * D2R);
  return [[cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx], [cx * sz, cx * cz, -sx], [-sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]];
}
function eulerYXZ(m) {
  const r6 = (v) => Math.round(v * 1e6) / 1e6, w = (a) => r6(((a * R2D) + 540) % 360 - 180);
  const x = Math.asin(Math.max(-1, Math.min(1, -m[1][2])));
  if (Math.abs(m[1][2]) < 0.9999999) return { rx: w(x), ry: w(Math.atan2(m[0][2], m[2][2])), rz: w(Math.atan2(m[1][0], m[1][1])) };
  return { rx: w(x), ry: w(Math.atan2(-m[2][0], m[0][0])), rz: 0 };
}
const mmul = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
/** +1 = projector on the audience side of the screen, -1 = behind it (rear projection). */
export const sideOf = (pj) => (pj && pj.rear ? -1 : 1);
/** Lens shift signs, screen frame → projector frame: ceiling turns the body over (both flip), rear turns it around (H flips). */
export const shiftSigns = (pj) => { const c = pj && pj.ceiling ? -1 : 1; return { h: c * sideOf(pj), v: c }; };
/** Orientation of a projector square to a screen (stage rotation st): rear = turned 180° about the screen's up axis,
 *  ceiling = rolled 180°. Front, floor-standing: the screen's own rotation. */
export function squareRotation(st, pj, tilt = 0, pan = 0) {
  let m = matYXZ(st.rx || 0, st.ry || 0, st.rz || 0);
  if (pj && pj.rear) m = mmul(m, [[-1, 0, 0], [0, 1, 0], [0, 0, -1]]);
  // tilted / panned (lens finder « projecteur incliné »): aimed down by `tilt`°, towards the screen's left by `pan`° (screen axes)
  if (tilt || pan) m = mmul(m, matYXZ(-tilt, pj && pj.rear ? -pan : pan, 0));
  if (pj && pj.ceiling) m = mmul(m, [[-1, 0, 0], [0, -1, 0], [0, 0, 1]]);
  if (pj && pj.portrait) m = mmul(m, [[0, -1, 0], [1, 0, 0], [0, 0, 1]]);   // on its side (« sur la tranche »): body right = screen up
  return eulerYXZ(m);
}
/** Screen-frame lens shift (% of the image width sh / height sv on the screen) → the projector's own shifts.
 *  Portrait body (rolled 90°): its horizontal shift moves the image up the screen, its vertical shift to the left. */
export function bodyShift(pj, sh, sv) {
  const sg = shiftSigns(pj), h = sg.h * sh, v = sg.v * sv;
  return pj && pj.portrait ? { shiftH: v, shiftV: -h } : { shiftH: h, shiftV: v };
}
/** Inverse of bodyShift: the projector's shifts → screen frame { sh, sv }. */
export function screenShift(pj) {
  const sg = shiftSigns(pj), H = +pj.shiftH || 0, V = +pj.shiftV || 0;
  const h = pj.portrait ? -V : H, v = pj.portrait ? H : V;
  return { sh: sg.h * h, sv: sg.v * v };
}
/** Image aspect on the screen (width / height): portrait bodies give a portrait image. */
export const screenAspect = (pj) => { const a = (pj.resW || 16) / (pj.resH || 9); return pj && pj.portrait ? 1 / a : a; };
/** Stack label: '', 'dual', 'trio', '×4'. */
export const stackLabel = (pj) => { const n = Math.max(1, +pj.stack || 1); return n === 2 ? 'dual' : n === 3 ? 'trio' : n > 3 ? '×' + n : ''; };
/** Mirror a projector through the plane of a screen (front ↔ rear), keeping the image where it is: position reflected,
 *  orientation reflected (x axis negated to stay a rotation), horizontal lens shift negated. Edits pj. */
export function mirrorThroughScreen(pj, s) {
  const sa = M.stageAxes(s.stage);
  const n = [sa.right[1] * sa.up[2] - sa.right[2] * sa.up[1], sa.right[2] * sa.up[0] - sa.right[0] * sa.up[2], sa.right[0] * sa.up[1] - sa.right[1] * sa.up[0]];
  const c = [s.stage.x, s.stage.y, s.stage.z];
  const P = [pj.x, pj.y, pj.z], k = 2 * ((P[0] - c[0]) * n[0] + (P[1] - c[1]) * n[1] + (P[2] - c[2]) * n[2]);
  const ref = (v) => { const d = 2 * (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]); return [v[0] - d * n[0], v[1] - d * n[1], v[2] - d * n[2]]; };
  const m = matYXZ(pj.rx || 0, pj.ry || 0, pj.rz || 0);
  const col = (j) => [m[0][j], m[1][j], m[2][j]];
  const x = ref(col(0)).map((v) => -v), y = ref(col(1)), z = ref(col(2));
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  Object.assign(pj, { x: r6(P[0] - k * n[0]), y: r6(P[1] - k * n[1]), z: r6(P[2] - k * n[2]), ...eulerYXZ([[x[0], y[0], z[0]], [x[1], y[1], z[1]], [x[2], y[2], z[2]]]), shiftH: r6(-(pj.shiftH || 0)) });
  return pj;
}

/** Frustum per unit of depth: { l, r, b, t } (image plane at depth 1), aspect, centre offsets. */
export function frustum(pj) {
  const tr = Math.max(0.05, +pj.tr || 1);
  const aspect = (pj.resW || 16) / (pj.resH || 9);
  const hw = 1 / (2 * tr), hh = hw / aspect;
  const cx = (+pj.shiftH || 0) / 100 * (1 / tr), cy = (+pj.shiftV || 0) / 100 * (1 / tr) / aspect;
  return { l: cx - hw, r: cx + hw, b: cy - hh, t: cy + hh, cx, cy, aspect, tr };
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Direction of the image centre (lens shift included). */
export function centreRay(pj) {
  const ax = projAxes(pj), f = frustum(pj);
  return { o: [pj.x, pj.y, pj.z], d: norm(add(add(ax.fwd, ax.right, f.cx), ax.up, f.cy)), ax, f };
}

/**
 * Nearest flat projection screen hit by the image centre: { s, t (distance along the ray), depth (along the axis),
 * cosI (incidence) } or null. Curved screens are approximated by their chord plane.
 */
export function hitScreen(p, pj) {
  const { o, d, ax } = centreRay(pj);
  let best = null;
  for (const s of p.surfaces) {
    if (s.kind !== 'proj' || !s.stage.placed || s.visible === false || s.stage.rail) continue;
    const sa = M.stageAxes(s.stage);
    const n = [sa.right[1] * sa.up[2] - sa.right[2] * sa.up[1], sa.right[2] * sa.up[0] - sa.right[0] * sa.up[2], sa.right[0] * sa.up[1] - sa.right[1] * sa.up[0]];
    const den = dot(d, n);
    if (Math.abs(den) < 1e-6) continue;
    const c = [s.stage.x, s.stage.y, s.stage.z];
    const t = dot([c[0] - o[0], c[1] - o[1], c[2] - o[2]], n) / den;
    if (t <= 0.05) continue;
    const q = add(o, d, t), rel = [q[0] - c[0], q[1] - c[1], q[2] - c[2]];
    const m = M.surfaceMeters(p, s);
    if (Math.abs(dot(rel, sa.right)) > m.w / 2 + 1e-3 || Math.abs(dot(rel, sa.up)) > m.h / 2 + 1e-3) continue;
    if (!best || t < best.t) best = { s, t, depth: t * dot(d, ax.fwd), cosI: Math.abs(den) };
  }
  return best;
}

/** Image size, brightness and pixel size at a given axial depth (m). */
export function imageAt(pj, depth, { gain = 1, cosI = 1, axial = 1 } = {}) {
  const f = frustum(pj);
  const Wb = depth / f.tr, Hb = Wb / f.aspect;                  // the body's own image
  const W = pj.portrait ? Hb : Wb, H = pj.portrait ? Wb : Hb;    // as seen on the screen
  const lm = (+pj.lumens || 0) * Math.max(1, +pj.stack || 1);
  const lux = W > 0 && H > 0 ? lm / (W * H) * cosI / Math.max(0.2, axial) : 0;
  return { W, H, lux, nits: lux * gain / Math.PI, pxmm: Wb / (pj.resW || 1) * 1000, dist: depth };
}

/** Full report for the inspector: hit screen + image + throw check against the lens range. */
export function report(p, pj) {
  const hit = hitScreen(p, pj);
  const { d, ax } = centreRay(pj);
  const r = { hit, trOk: (+pj.tr >= (+pj.trMin || 0) - 1e-6) && (+pj.tr <= (+pj.trMax || 99) + 1e-6) };
  if (hit) Object.assign(r, imageAt(pj, hit.depth, { gain: hit.s.gain || 1, cosI: hit.cosI, axial: dot(d, ax.fwd) }), { dist: hit.t });
  return r;
}

/** Throw ratio a lens needs to fill width W (m) from distance D (m), and the library lenses that can do it. */
/**
 * How the projector shows its input signal (output o.w × o.h) on its native raster (resW × resH): scaled to fit, centred,
 * black bars around (UHD 3840 × 2160 on a 4K+ 3840 × 2400 panel: 1:1, 120 px bars top and bottom).
 * raster = signal · k + (ox, oy). No output (or same size): identity.
 */
export function signalFit(pj, o) {
  const W = +pj.resW || 0, H = +pj.resH || 0;
  if (!o || !(o.w > 0) || !(o.h > 0) || !W || !H || (o.w === W && o.h === H)) return { k: 1, ox: 0, oy: 0, same: true };
  const k = Math.min(W / o.w, H / o.h);
  return { k, ox: (W - o.w * k) / 2, oy: (H - o.h * k) / 2, same: false };
}
export function throwFor(D, W) { return W > 0 ? D / W : 0; }
export function lensesFor(model, tr) { return (model && model.lenses || []).filter((l) => tr >= l.trMin - 1e-6 && tr <= (l.trMax || l.trMin) + 1e-6); }

/**
 * Blend plan for cols × rows projectors filling a screen of physW × physH metres, pixel for pixel (no scaling).
 * overlap / overlapV = fraction of the projector width / height shared with the neighbour.
 * Returns the screen content size, overlaps (px), each cell's slice and its 3D offset, plus optics (image size, distance, lux).
 */
export function planBlend(o) {
  const cols = Math.max(1, Math.round(o.cols || 1)), rows = Math.max(1, Math.round(o.rows || 1));
  const bW = Math.max(16, Math.round(o.resW)), bH = Math.max(16, Math.round(o.resH));
  const portrait = !!o.portrait;                          // bodies on their side: each one covers resH × resW on the screen
  // input signal (output) other than the native raster (2560 × 1600 into a 4K projector): the plan is in signal pixels,
  // the projector shows the signal fitted and centred on its raster (signalFit); the throw is about the whole raster
  const sig = o.sigW > 0 && o.sigH > 0 && (Math.round(o.sigW) !== bW || Math.round(o.sigH) !== bH) ? { w: Math.round(o.sigW), h: Math.round(o.sigH) } : null;
  const sk = sig ? Math.min(bW / sig.w, bH / sig.h) : 1;
  const gW = sig ? sig.w : bW, gH = sig ? sig.h : bH;     // pixel grid of one projector (landscape output)
  const resW = portrait ? gH : gW, resH = portrait ? gW : gH;
  let ox = cols > 1 ? Math.round(resW * M.clamp(+o.overlap || 0, 0, 0.5)) : 0;
  const oy = rows > 1 ? Math.round(resH * M.clamp(o.overlapV != null ? +o.overlapV : (+o.overlap || 0), 0, 0.5)) : 0;
  const physW = Math.max(0.1, +o.physW || 1), physH = Math.max(0.1, +o.physH || 1);
  // fit 'height': the projectors' raster height covers the screen height exactly; the horizontal overlap follows
  // (what is left over across the width), instead of the width being covered with a fixed overlap ('width')
  // wrap: 360° screen (closed loop) — the last projector overlaps the first across the seam, every column has an overlap
  const wrap = !!o.wrap && cols > 1;
  const fitH = o.fit === 'height' && !wrap;
  let gapH = 0;
  if (fitH) {
    const Hc0 = rows * resH - (rows - 1) * oy;
    const Wneed = Math.round(Hc0 * physW / physH);
    if (o.overlapFixed) gapH = Math.max(0, Wneed - (cols * resW - (cols - 1) * ox));   // overlap imposed: the row may spill past the sides
    else if (cols > 1) { ox = Math.round((cols * resW - Wneed) / (cols - 1)); if (ox < 0) { gapH = -ox; ox = 0; } }
    else gapH = Math.max(0, Wneed - resW);
  }
  const W = wrap ? cols * (resW - ox) : fitH ? Math.round((rows * resH - (rows - 1) * oy) * physW / physH) : cols * resW - (cols - 1) * ox;   // content width
  const H = Math.max(1, Math.round(W * physH / physW));    // screen content height (square pixels)
  const Hc = rows * resH - (rows - 1) * oy;               // covered height
  const offY = Math.round((Hc - H) / 2);                   // > 0: image spills above / below the screen, < 0: not covered
  const mx = physW / W;                                    // metres per pixel on the screen
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x0 = wrap ? c * (resW - ox) : c * (resW - ox) + Math.round((W - (cols * resW - (cols - 1) * ox)) / 2), y0 = r * (resH - oy) - offY;   // raster origin in screen px (fit height: row centred)
    const sy0 = Math.max(0, y0), sy1 = Math.min(H, y0 + resH);
    const sx0 = Math.max(0, x0), sx1 = Math.min(W, x0 + resW);   // clipped to the screen (fit height: rounding at the edges)
    if (sy1 <= sy0 || sx1 <= sx0) continue;
    cells.push({
      c, r, src: { x: sx0, y: sy0, w: sx1 - sx0, h: sy1 - sy0 },
      // portrait: the slice turns 90° clockwise on the landscape output, the screen's top lands on the raster's right
      out: portrait ? { x: gW - (sy0 - y0) - (sy1 - sy0), y: sx0 - x0 } : { x: sx0 - x0, y: sy0 - y0 },
      blend: { l: c > 0 || wrap ? ox : 0, r: c < cols - 1 ? ox : 0, t: r > 0 && y0 >= 0 ? oy : 0, b: r < rows - 1 && y0 + resH <= H ? oy : 0 },
      // wrap: the last column's right part goes past the seam onto the start of the screen (second slice, soft edge)
      wrapSrc: wrap && c === cols - 1 && x0 + resW > W ? { x: 0, y: sy0, w: x0 + resW - W, h: sy1 - sy0 } : null,
      dx: (x0 + resW / 2 - W / 2) * mx, dy: -(y0 + resH / 2 - H / 2) * mx
    });
  }
  const imgW = (portrait ? bH : bW) / sk * mx, imgH = (portrait ? bW : bH) / sk * mx;   // the whole raster on the screen
  const imgB = portrait ? imgH : imgW;                     // width of the body's image: what the throw ratio is about
  const tr = o.tr > 0 ? +o.tr : (o.dist > 0 ? o.dist / imgB : 1.5);
  const dist = tr * imgB;
  const lm = (+o.lumens || 0) * Math.max(1, +o.stack || 1);
  // overlaps receive two (four in corners) projectors: report the single-projector level, the blend evens it out
  const lux = lm / (imgW * imgH);
  return { cols, rows, resW, resH, bodyW: bW, bodyH: bH, outW: gW, outH: gH, sig, portrait, wrap, fit: fitH ? 'height' : 'width', gapH, spillH: fitH ? Math.max(0, Math.round(((cols * resW - (cols - 1) * ox) - W) / 2)) : 0, overlapPct: resW ? ox / resW * 100 : 0, ox, oy, W, H, Hc, offY, mx, imgW, imgH, tr, dist, lux, nits: lux * (+o.gain || 1) / Math.PI, cells, physW, physH,
    underCover: offY < 0, spillPx: Math.max(0, offY) };
}

/**
 * Apply a blend plan to the project: projection screen size, one output + one projector per cell, slices with soft edges,
 * projectors placed in front of the screen (screen placed at the origin if it was not in 3D yet). Previous projectors /
 * outputs generated for this screen are replaced. Returns the created projector ids.
 */
export function applyBlend(p, surfaceId, plan, o) {
  const s = M.getSurface(p, surfaceId);
  if (!s) return [];
  s.kind = 'proj'; M.projPatternFix(s); s.phys = { w: plan.physW, h: plan.physH }; s.w = plan.W; s.h = plan.H; s.wholeTiles = false; s.panel = null; s.pitch = 0;
  s.gain = +o.gain || 1;
  const cell = Math.max(32, Math.round(plan.resW / 8));
  s.tile = { mode: 'px', tw: cell, th: cell, cols: 1, rows: 1 };
  if (!s.stage.placed) s.stage = { ...s.stage, placed: true, x: 0, y: Math.round((plan.physH / 2 + (+o.base || 0.5)) * 1000) / 1000, z: 0, rx: 0, ry: 0, rz: 0, rail: '' };
  // remove what a previous run generated for this screen
  const old = p.projectors.filter((x) => x.surf === surfaceId);
  const oldOuts = new Set(old.map((x) => x.out).filter(Boolean));
  p.projectors = p.projectors.filter((x) => x.surf !== surfaceId);
  p.slices = p.slices.filter((sl) => sl.surfaceId !== surfaceId);
  for (const id of oldOuts) if (!p.slices.some((sl) => sl.out === id)) p.outputs = p.outputs.filter((x) => x.id !== id);
  const lib = libModel(o.lib), lens = libLens(lib, o.lens);
  const sa = M.stageAxes(s.stage);
  const n = [sa.right[1] * sa.up[2] - sa.right[2] * sa.up[1], sa.right[2] * sa.up[0] - sa.right[0] * sa.up[2], sa.right[0] * sa.up[1] - sa.right[1] * sa.up[0]];
  const base = (o.prefix || 'PROJ').trim() || 'PROJ';
  const startN = p.projectors.length + 1;
  const r3 = (v) => Math.round(v * 1000) / 1000;
  const ids = [];
  plan.cells.forEach((cl, i) => {
    const name = `${base} ${startN + i}`;
    const pr = !!plan.portrait, bW = plan.bodyW || plan.resW, bH = plan.bodyH || plan.resH;
    const out = M.newOutput({ name, w: plan.outW || bW, h: plan.outH || bH, proj: true });   // the projector's input (its raster, or the signal chosen)
    p.outputs.push(out);
    p.slices.push(M.newSlice(s, out.id, { src: cl.src, x: cl.out.x, y: cl.out.y, rot: pr ? 90 : 0, blend: cl.blend }));
    if (cl.wrapSrc && !pr) {                               // 360°: the part past the seam, at the right end of the raster, fading out
      const ws = cl.wrapSrc;
      p.slices.push(M.newSlice(s, out.id, { src: ws, x: cl.out.x + cl.src.w, y: cl.out.y, rot: 0, blend: { l: 0, r: ws.w, t: cl.blend.t, b: cl.blend.b } }));
    }
    const sv = +o.shiftV || 0;
    const dy = cl.dy - sv / 100 * plan.imgH;              // lens shift up = projector lower, image unchanged
    const side = s.rearProj ? -1 : 1;                     // rear-projection screen: projectors behind it
    const pos = [0, 1, 2].map((k) => [s.stage.x, s.stage.y, s.stage.z][k] + sa.right[k] * cl.dx + sa.up[k] * dy + n[k] * plan.dist * side);
    const rot = squareRotation(s.stage, { rear: !!s.rearProj, portrait: pr });
    const bs = pr ? bodyShift({ rear: !!s.rearProj, portrait: true }, 0, sv) : { shiftH: 0, shiftV: sv };
    const pj = M.newProjector({
      name, surf: surfaceId, out: out.id, lib: lib ? lib.id : '', brand: lib ? lib.brand : '', model: lib ? lib.model : (o.modelName || ''),
      resW: bW, resH: bH, portrait: pr, lumens: +o.lumens || (lib && lib.lumens) || 0, stack: Math.max(1, +o.stack || 1),
      lens: lens ? lens.id : '', trMin: lens ? lens.trMin : plan.tr, trMax: lens ? (lens.trMax || lens.trMin) : plan.tr, tr: r3(plan.tr),
      shiftH: bs.shiftH, shiftV: bs.shiftV, shiftRangeH: shiftRanges(lib, lens).H, shiftRangeV: shiftRanges(lib, lens).V, shiftConv: lib ? lib.shiftConv : 'full',
      x: r3(pos[0]), y: r3(pos[1]), z: r3(pos[2]), rx: rot.rx, ry: rot.ry, rz: rot.rz, rear: !!s.rearProj, follow: true, posScr: surfaceId,
      kg: (lib && lib.kg) || 0, watts: (lib && lib.watts) || 0, color: PROJ_COLORS[i % PROJ_COLORS.length]
    });
    p.projectors.push(pj);
    ids.push(pj.id);
  });
  return ids;
}

export const PROJ_COLORS = ['#4F8BFF', '#FFB020', '#2EE6A8', '#FF5DA2', '#B98CFF', '#5FD3FF', '#FF7A45', '#C6F432'];

/** Projector from a library model (+ lens), at a position. */
export function projectorFrom(libId, lensId, props = {}) {
  const lib = libModel(libId), lens = libLens(lib, lensId) || (lib && lib.lenses && lib.lenses[0]) || null;
  const trMin = lens ? lens.trMin : 1.2, trMax = lens ? (lens.trMax || lens.trMin) : 2.4;
  return M.newProjector({
    lib: lib ? lib.id : '', brand: lib ? lib.brand : '', model: lib ? lib.model : '',
    resW: lib ? lib.resW : 1920, resH: lib ? lib.resH : 1200, lumens: lib ? lib.lumens : 10000,
    lens: lens ? lens.id : '', trMin, trMax, tr: Math.round((trMin + trMax) / 2 * 100) / 100,
    shiftRangeH: shiftRanges(lib, lens).H, shiftRangeV: shiftRanges(lib, lens).V, shiftConv: lib ? lib.shiftConv : 'full',
    kg: (lib && lib.kg) || 0, watts: (lib && lib.watts) || 0, ...props
  });
}

/** Change model / lens of an existing projector, keeping its place; throw ratio clamped into the new lens range. */
export function setModel(pj, libId, lensId) {
  const lib = libModel(libId);
  if (!lib) { pj.lib = ''; return; }
  const lens = libLens(lib, lensId) || lib.lenses.find((l) => pj.tr >= l.trMin && pj.tr <= (l.trMax || l.trMin)) || lib.lenses[0] || null;
  Object.assign(pj, { lib: lib.id, brand: lib.brand, model: lib.model, resW: lib.resW, resH: lib.resH, lumens: lib.lumens, kg: lib.kg || 0, watts: lib.watts || 0 });
  setLens(pj, lib, lens);
}
export function setLens(pj, lib, lens) {
  if (!lens) { pj.lens = ''; return; }
  pj.lens = lens.id; pj.trMin = lens.trMin; pj.trMax = lens.trMax || lens.trMin;
  pj.tr = Math.round(M.clamp(pj.tr, pj.trMin, pj.trMax) * 1000) / 1000;
  const sr = shiftRanges(lib, lens);
  pj.shiftRangeH = sr.H; pj.shiftRangeV = sr.V; pj.shiftConv = lib.shiftConv;
  pj.shiftH = M.clamp(pj.shiftH, pj.shiftRangeH[0], pj.shiftRangeH[1]); pj.shiftV = M.clamp(pj.shiftV, pj.shiftRangeV[0], pj.shiftRangeV[1]);
}


// ==================================================================== precise geometry on a flat screen
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function screenFrame(p, s) {
  const sa = M.stageAxes(s.stage);
  return { c: [s.stage.x, s.stage.y, s.stage.z], r: sa.right, u: sa.up, n: cross(sa.right, sa.up), m: M.surfaceMeters(p, s) };
}
/** Ray (per unit depth offsets x, y in the image plane) ∩ screen plane → { u, v (m from the screen centre), t, q }. */
function rayOnScreen(pj, ax, F, x, y) {
  const d = add(add(ax.fwd, ax.right, x), ax.up, y);
  const den = dot(d, F.n);
  if (Math.abs(den) < 1e-9) return null;
  const t = dot(sub(F.c, [pj.x, pj.y, pj.z]), F.n) / den;
  if (t <= 0) return null;
  const q = add([pj.x, pj.y, pj.z], d, t), rel = sub(q, F.c);
  return { u: dot(rel, F.r), v: dot(rel, F.u), q, t, d };
}

/**
 * Exact image footprint of a projector on a flat screen (curved screens: chord plane): the 4 corners and the centre in
 * screen coordinates (m, from the screen centre, + = right / up), edge overshoot against the screen, keystone, pixel size
 * and illuminance at the centre and the corners. Null when the image does not reach the screen plane.
 */
export function footprint(p, pj, s) {
  const ax = projAxes(pj), f = frustum(pj), F = screenFrame(p, s);
  const pts = { tl: [f.l, f.t], tr: [f.r, f.t], br: [f.r, f.b], bl: [f.l, f.b], c: [f.cx, f.cy] };
  const out = {};
  for (const [k, [x, y]] of Object.entries(pts)) { const h = rayOnScreen(pj, ax, F, x, y); if (!h) return null; out[k] = h; }
  const pxStep = (f.r - f.l) / (pj.resW || 1);
  const lm = (+pj.lumens || 0) * Math.max(1, +pj.stack || 1);
  const A1 = (f.r - f.l) * (f.t - f.b);                       // image area at depth 1
  const at = (k) => {
    const [x, y] = pts[k], h = out[k];
    const h2 = rayOnScreen(pj, ax, F, x + (k === 'tr' || k === 'br' ? -pxStep : pxStep), y);
    const px = h2 ? Math.hypot(h2.u - h.u, h2.v - h.v) * 1000 : 0;
    const z = h.t * dot(h.d, ax.fwd);                           // axial depth (d is not normalised: t·d·fwd)
    const dist = h.t * Math.hypot(h.d[0], h.d[1], h.d[2]);
    const cosT = z / dist;
    const L = norm(sub([pj.x, pj.y, pj.z], h.q));
    const cosI = Math.abs(dot(L, F.n));
    const lux = lm / (A1 * z * z) * cosI / Math.max(1e-3, cosT);
    return { px, lux, nits: lux * (s.gain || 1) / Math.PI, dist };
  };
  const pc = {}; for (const k of Object.keys(pts)) pc[k] = at(k);
  const W2 = F.m.w / 2, H2 = F.m.h / 2;
  const us = ['tl', 'tr', 'br', 'bl'].map((k) => out[k].u), vs = ['tl', 'tr', 'br', 'bl'].map((k) => out[k].v);
  const topW = Math.hypot(out.tr.u - out.tl.u, out.tr.v - out.tl.v), botW = Math.hypot(out.br.u - out.bl.u, out.br.v - out.bl.v);
  const leftH = Math.hypot(out.tl.u - out.bl.u, out.tl.v - out.bl.v), rightH = Math.hypot(out.tr.u - out.br.u, out.tr.v - out.br.v);
  const luxes = ['tl', 'tr', 'br', 'bl', 'c'].map((k) => pc[k].lux);
  return {
    s, corners: out, centre: out.c, per: pc,
    // overshoot (> 0) or gap (< 0) of the image beyond each screen edge, in metres (worst corner)
    over: { l: -W2 - Math.min(...us), r: Math.max(...us) - W2, t: Math.max(...vs) - H2, b: -H2 - Math.min(...vs) },
    // image size as seen on the screen (portrait body: its top / bottom edges run vertically)
    size: pj.portrait ? { topW: leftH, botW: rightH, leftH: topW, rightH: botW, w: (leftH + rightH) / 2, h: (topW + botW) / 2 } : { topW, botW, leftH, rightH, w: (topW + botW) / 2, h: (leftH + rightH) / 2 },
    keyH: (topW - botW) / Math.max(topW, botW) * 100,       // + = wider at the top
    keyV: (rightH - leftH) / Math.max(rightH, leftH) * 100,   // + = taller on the right
    pxMin: Math.min(...['tl', 'tr', 'br', 'bl', 'c'].map((k) => pc[k].px)), pxMax: Math.max(...['tl', 'tr', 'br', 'bl', 'c'].map((k) => pc[k].px)),
    uniformity: Math.min(...luxes) / Math.max(...luxes) * 100,
    distAxis: out.c.t * dot(out.c.d, ax.fwd)
  };
}

/**
 * Inverse calculation ("caler l'image"): image of width W (m) centred at (cu, cv) on the screen, projector square to the
 * screen (same rotation; +180° roll when ceiling-mounted). Modes:
 *   'position'    keep where the projector is → zoom (throw ratio) + lens shift
 *   'zoom'        keep zoom and lens shift → projector position
 *   'zoomHeight'  keep zoom, lens shift H and rigging height (world Y) → distance + vertical shift
 * Returns the new values (stored conventions) and range checks; never edits the project.
 */
export function solveFit(p, pj, s, { W, cu = 0, cv = 0, mode = 'position' } = {}) {
  const F = screenFrame(p, s);
  const aspect = screenAspect(pj);
  const H = W / aspect, Wb = pj.portrait ? H : W;              // throw ratio = distance / width of the BODY's image
  const side = sideOf(pj);
  const rot = squareRotation(s.stage, pj);
  const Fn = F.n.map((v) => v * side);                         // towards the projector's side of the screen
  const P = [pj.x, pj.y, pj.z], rel = sub(P, F.c);
  let pu = dot(rel, F.r), pv = dot(rel, F.u), pz = dot(rel, Fn);
  let tr = pj.tr, { sh, sv } = screenShift(pj);               // shifts in the screen frame
  if (mode === 'position') {
    if (pz <= 0.01) return { error: 'behind' };
    tr = pz / Wb; sh = (cu - pu) / W * 100; sv = (cv - pv) / H * 100;
  } else if (mode === 'zoom') {
    pz = tr * Wb; pu = cu - sh / 100 * W; pv = cv - sv / 100 * H;
  } else {
    // world height fixed: solve along the screen normal / up (works for any screen tilt that keeps up·Y ≠ 0)
    pz = tr * Wb; pu = cu - sh / 100 * W;
    const base = add(add(F.c, F.r, pu), Fn, pz);           // projector with pv = 0
    if (Math.abs(F.u[1]) < 1e-6) return { error: 'flat' };
    pv = (pj.y - base[1]) / F.u[1];
    sv = (cv - pv) / H * 100;
  }
  const pos = add(add(add(F.c, F.r, pu), F.u, pv), Fn, pz);
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const bs = bodyShift(pj, sh, sv);
  const res = { tr: r6(tr), shiftH: r6(bs.shiftH), shiftV: r6(bs.shiftV), x: r6(pos[0]), y: r6(pos[1]), z: r6(pos[2]), ...rot, dist: pz, W, H };
  const lib = libModel(pj.lib);
  res.trOk = tr >= (pj.trMin || 0) - 1e-9 && tr <= (pj.trMax || 99) + 1e-9;
  res.svOk = res.shiftV >= pj.shiftRangeV[0] - 1e-9 && res.shiftV <= pj.shiftRangeV[1] + 1e-9;
  res.shOk = res.shiftH >= pj.shiftRangeH[0] - 1e-9 && res.shiftH <= pj.shiftRangeH[1] + 1e-9;
  res.lenses = lib ? lensesFor(lib, tr).map((l) => {
    const r = shiftRanges(lib, l);
    return { id: l.id, name: l.name, shiftOk: res.shiftV >= r.V[0] && res.shiftV <= r.V[1] && res.shiftH >= r.H[0] && res.shiftH <= r.H[1] };
  }) : [];
  return res;
}

// ==================================================================== lens finder
/**
 * Lenses able to put an image on a screen of sW × sH metres from distance D (m, lens front → screen, square to it).
 * fit: 'width' | 'height' | 'cover' (overfill both) | 'contain' (whole image inside the screen).
 * offV / offH: lens position relative to the screen centre (m, + = above / right) → lens shift the image needs.
 * Returns one entry per model (image size, needed throw ratio, brightness) with its fitting lenses, plus the nearest
 * lenses when none fits (and the distance they would need).
 */
/**
 * Tilted (and / or panned) projector in front of a vertical screen: the image is a trapezoid. Lens at offH / offV from
 * the screen centre (m), D = horizontal distance to the screen plane, tilt / pan in degrees (+ = aimed down / towards
 * the screen centre from the right). The lens shift puts the image centre ray on the screen centre.
 * Returns the throw ratio (axial, on the image width) that covers the screen as asked by `fit` — the nearest edge
 * decides — with the trapezoid it draws (keystone, share of the pixels left after digital correction, shift needed).
 */
export function tiltedThrow({ sW, sH, D, offV = 0, offH = 0, tilt = 0, pan = 0, aspect = 16 / 9, fit = 'cover' }) {
  const th = tilt * Math.PI / 180, ph = pan * Math.PI / 180;
  const f = [-Math.sin(ph) * Math.cos(th), -Math.sin(th), Math.cos(ph) * Math.cos(th)], r = [Math.cos(ph), 0, Math.sin(ph)];
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const w = [-offH, -offV, D], wf = dot(w, f);
  if (!(wf > 1e-6)) return null;                                   // screen centre behind the lens
  const x0 = dot(w, r) / wf, c0 = dot(w, u) / wf;                  // centre ray on the unit image plane
  const hit = (x, y) => { const d = [f[0] + x * r[0] + y * u[0], f[1] + x * r[1] + y * u[1], f[2] + x * r[2] + y * u[2]]; if (!(d[2] > 1e-6)) return null; const t = D / d[2]; return { x: offH + t * d[0], y: offV + t * d[1] }; };
  const quad = (a) => { const b = a / aspect; const q = [hit(x0 - a, c0 + b), hit(x0 + a, c0 + b), hit(x0 + a, c0 - b), hit(x0 - a, c0 - b)]; return q.every(Boolean) ? q : null; };   // tl tr br bl
  const inside = (q, P) => { let sg = 0; for (let i = 0; i < 4; i++) { const A = q[i], B = q[(i + 1) % 4], cr = (B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x); if (Math.abs(cr) < 1e-12) continue; const s1 = Math.sign(cr); if (sg && s1 !== sg) return false; sg = s1; } return true; };
  const midH = (q) => (Math.hypot(q[0].x - q[3].x, q[0].y - q[3].y) + Math.hypot(q[1].x - q[2].x, q[1].y - q[2].y)) / 2;
  const midW = (q) => (Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) + Math.hypot(q[2].x - q[3].x, q[2].y - q[3].y)) / 2;
  const ok = (a) => {
    const q = quad(a); if (!q) return fit === 'contain' ? false : true;
    if (fit === 'contain') return q.every((P) => Math.abs(P.x) <= sW / 2 + 1e-9 && Math.abs(P.y) <= sH / 2 + 1e-9);
    const hx = fit === 'height' ? Math.min(sW / 2, midW(q) / 2 * 0.999) : sW / 2, hy = fit === 'width' ? Math.min(sH / 2, midH(q) / 2 * 0.999) : sH / 2;
    return [[-hx, hy], [hx, hy], [hx, -hy], [-hx, -hy]].every(([x, y]) => inside(q, { x, y }));
  };
  // covering grows with the image (a = half width on the unit plane): smallest a that covers, largest that stays inside
  let lo = 1e-4, hi = 4;
  if (fit === 'contain') { if (!ok(lo)) return null; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } }
  else { if (!ok(hi)) return null; for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; } }
  const a = fit === 'contain' ? lo : hi, q = quad(a);
  if (!q) return null;
  const topW = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y), botW = Math.hypot(q[2].x - q[3].x, q[2].y - q[3].y);
  const leftH = Math.hypot(q[0].x - q[3].x, q[0].y - q[3].y), rightH = Math.hypot(q[1].x - q[2].x, q[1].y - q[2].y);
  let area = 0; for (let i = 0; i < 4; i++) { const A = q[i], B = q[(i + 1) % 4]; area += A.x * B.y - B.x * A.y; } area = Math.abs(area) / 2;
  const used = Math.min(sW, fit === 'height' ? sH * aspect : sW) * Math.min(sH, fit === 'width' ? sW / aspect : sH);   // screen part the corrected image keeps
  const b = a / aspect;
  return { tr: 1 / (2 * a), quad: q, topW, botW, leftH, rightH, W: (topW + botW) / 2, H: (leftH + rightH) / 2, area,
    keyH: (topW - botW) / Math.max(topW, botW) * 100, keyV: (leftH - rightH) / Math.max(leftH, rightH) * 100,
    pxUsed: Math.min(100, (fit === 'contain' ? 100 : used / area * 100)),
    shV: c0 / (2 * b) * 100, shH: x0 / (2 * a) * 100,             // stored convention (% of the full image)
    axial: wf, aimed: Math.atan2(offV, D) * 180 / Math.PI };
}

export function findLenses({ sW, sH, D, fit = 'width', offV = 0, offH = 0, gain = 1, models = PROJECTOR_LIBRARY, custom = null, portrait = false, tilt = null, pan = 0 }) {
  const out = [];
  const list = custom ? [custom, ...models] : models;
  for (const m of list) {
    const aspect = portrait ? m.resH / m.resW : m.resW / m.resH;   // image aspect on the screen (portrait = body on its side)
    const sqW = fit === 'height' ? sH * aspect : fit === 'cover' ? Math.max(sW, sH * aspect) : fit === 'contain' ? Math.min(sW, sH * aspect) : sW;
    const sqH = sqW / aspect;
    // image centre = screen centre: the shift moves it from the lens axis by −off
    const sq = { tr: D / (portrait ? sqH : sqW), shV: -offV / sqH * 100, shH: -offH / sqW * 100 };
    const tl = tilt != null && !portrait ? tiltedThrow({ sW, sH, D, offV, offH, tilt, pan, aspect, fit }) : null;
    if (tilt != null && !portrait && !tl) continue;
    const W = tl ? tl.W : sqW, H = tl ? tl.H : sqH, Wb = portrait ? H : W;
    const tr = tl ? tl.tr : sq.tr;
    const shV = tl ? tl.shV : sq.shV, shH = tl ? tl.shH : sq.shH;   // stored convention (% of the full image)
    const lux = m.lumens / (tl ? tl.area : W * H);
    const lenses = (m.lenses || []).map((l) => {
      const trMax = l.trMax || l.trMin;
      const r = shiftRanges(m, l);
      const inZoom = tr >= l.trMin - 1e-9 && tr <= trMax + 1e-9;
      const bV = portrait ? -shH : shV, bH = portrait ? shV : shH;   // in the body's own frame
      const shiftOk = bV >= r.V[0] - 1e-9 && bV <= r.V[1] + 1e-9 && bH >= r.H[0] - 1e-9 && bH <= r.H[1] + 1e-9;
      // tilted: would the lens reach the screen square (no tilt, no keystone) with its shift alone?
      const sqV = portrait ? -sq.shH : sq.shV, sqH2 = portrait ? sq.shV : sq.shH;
      const squareOk = tl ? (sq.tr >= l.trMin - 1e-9 && sq.tr <= trMax + 1e-9 && sqV >= r.V[0] - 1e-9 && sqV <= r.V[1] + 1e-9 && sqH2 >= r.H[0] - 1e-9 && sqH2 <= r.H[1] + 1e-9) : null;
      return { lens: l, inZoom, shiftOk, squareOk, shiftKnown: r.published, zoom: trMax > l.trMin ? (tr - l.trMin) / (trMax - l.trMin) * 100 : null,
        dMin: tl ? D * l.trMin / tr : l.trMin * Wb, dMax: tl ? D * trMax / tr : trMax * Wb,   // tilted: horizontal distance (≈, same heights)
        gap: inZoom ? 0 : (tr < l.trMin ? l.trMin - tr : tr - trMax), rangeV: r.V, rangeH: r.H };
    });
    const fits = lenses.filter((x) => x.inZoom);
    const near = fits.length ? [] : lenses.slice().sort((a, b) => a.gap - b.gap).slice(0, 2);
    out.push({ model: m, W, H, tr, shV, shH, conv: m.shiftConv || 'full', lux, nits: lux * gain / Math.PI, pxmm: W / (portrait ? m.resH : m.resW) * 1000, fits, near, tilted: tl, square: sq });
  }
  return out;
}

/** Projects saved with an older library: model / lens ids → current ids (aliases), lens kept as is when unknown. */
export function migrateLibraryRefs(p) {
  for (const pj of p.projectors || []) {
    const m = libModel(pj.lib);
    if (!m) continue;
    pj.lib = m.id;
    const l = libLens(m, pj.lens);
    if (l) pj.lens = l.id;
  }
}

// ------------------------------------------------------------------ documents (screen sheets, synoptic, technical file)
/** Lens name of a projector (library name when known, else its id). */
export function lensName(pj) { const l = libLens(libModel(pj.lib), pj.lens); return l ? l.name : (pj.lens || ''); }
/** Every projector with its optics report and the projection screen it lights:
 *  the screen its centre ray hits in 3D, else the screen whose slices go to the projector's output. */
export function projectorRows(p) {
  return (p.projectors || []).map((pj) => {
    let r = { hit: null };
    try { r = report(p, pj); } catch (_) { /* not placed */ }
    let screen = r.hit ? r.hit.s : null;
    if (!screen && pj.surf) { const sf = M.getSurface(p, pj.surf); if (sf && sf.kind === 'proj') screen = sf; }   // made by the blend wizard
    if (!screen && pj.out) {
      const sl = (p.slices || []).find((x) => x.out === pj.out && (M.getSurface(p, x.surfaceId) || {}).kind === 'proj');
      screen = sl ? M.getSurface(p, sl.surfaceId) : null;
    }
    const lm = (+pj.lumens || 0) * Math.max(1, +pj.stack || 1);
    return { pj, r, screen, lm, out: (p.outputs || []).find((o) => o.id === pj.out) || null, model: ([pj.brand, pj.model].filter(Boolean).join(' ') || '—') + (stackLabel(pj) ? ' · ' + stackLabel(pj) : '') + (pj.portrait ? ' · portrait' : ''), lens: lensName(pj) };
  });
}
/** Projectors of one projection screen + totals (lumens, luminance, distances, blend zones, power, weight). */
export function screenProjection(p, s) {
  const rows = projectorRows(p).filter((x) => x.screen && x.screen.id === s.id);
  const m = M.surfaceMeters(p, s);
  const area = m.w * m.h;
  const lm = rows.reduce((a, x) => a + x.lm, 0);
  const gain = +s.gain || 1;
  const lux = area > 0 ? lm / area : 0;                      // average, before overlaps / losses
  const dists = rows.map((x) => x.r.dist).filter((d) => d > 0);
  const slices = (p.slices || []).filter((sl) => sl.surfaceId === s.id);
  const blends = slices.reduce((a, sl) => a + ['l', 'r', 't', 'b'].filter((k) => sl.blend && +sl.blend[k] > 0).length, 0) / 2;
  const blendPx = Math.max(0, ...slices.flatMap((sl) => ['l', 'r', 't', 'b'].map((k) => (sl.blend ? +sl.blend[k] || 0 : 0))));
  return {
    rows, m, area, lm, gain, lux, nits: lux * gain / Math.PI,
    distMin: dists.length ? Math.min(...dists) : 0, distMax: dists.length ? Math.max(...dists) : 0,
    pxmm: m.assumed ? 0 : m.w / Math.max(1, s.w) * 1000,
    blends: Math.round(blends), blendPx, slices,
    watts: rows.reduce((a, x) => a + (+x.pj.watts || 0) * Math.max(1, +x.pj.stack || 1), 0),
    kg: rows.reduce((a, x) => a + (+x.pj.kg || 0) * Math.max(1, +x.pj.stack || 1), 0)
  };
}

/**
 * Luminance (cd/m²) of a full-white pixel at the image centre of the brightest projector on its screen: the reference of
 * the automatic exposure, so a white screen lit by white shows white (not a grey made by an arbitrary 300 cd/m²). 0 = none.
 */
export function autoNits(p) {
  let best = 0;
  for (const pj of p.projectors || []) {
    if (pj.visible === false) continue;
    const s = (p.surfaces || []).find((x) => x.id === (pj.surf || pj.posScr)); if (!s || s.kind !== 'proj' || !s.stage || !s.stage.placed) continue;
    let fp = null; try { fp = footprint(p, pj, s); } catch (e) { fp = null; }
    const n = fp && fp.per && fp.per.c ? fp.per.c.nits : 0;
    if (n > best) best = n;
  }
  return best;
}
