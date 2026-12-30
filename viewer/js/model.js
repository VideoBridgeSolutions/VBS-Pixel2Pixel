// Pixel2Pixel — data model, presets, helpers
// Shared by the editor and the live output windows.
import { newSyn, newRack } from './devices.js';
import { FX_PERIOD } from './animfx.js';

export const APP_VERSION = '1.50.88';
export const FILE_FORMAT = 1;

// ------------------------------------------------------------------ colour presets
// 3 shades per family (light / mid / dark) — same families as the DVizion LED Parameters template.
export const COLOR_PRESETS = {
  Red:        ['#FF1A1A', '#B80000', '#6B0F0F'],
  Brown:      ['#C8783C', '#8A4A1E', '#4A2810'],
  Orange:     ['#FFA200', '#FF6A00', '#A33E00'],
  Yellow:     ['#FFF200', '#FFC400', '#A88200'],
  Lime:       ['#C8FF00', '#7FE000', '#3F7A00'],
  Green:      ['#00FF3C', '#00B82B', '#005E16'],
  Aquamarine: ['#4DFFC3', '#00C48F', '#00684B'],
  Teal:       ['#00C4B4', '#008C80', '#004A44'],
  Cyan:       ['#00FFFF', '#00A8FF', '#005E8C'],
  Blue:       ['#2E7BFF', '#0019FF', '#000C80'],
  Purple:     ['#B24DFF', '#8300FF', '#3E0080'],
  Pink:       ['#FF00CE', '#C2009C', '#66004F'],
  Salmon:     ['#FF8C7A', '#E8503C', '#8C2618'],
  RGB:        ['#FF0000', '#00FF00', '#0000FF'],
  Grey:       ['#BFBFBF', '#7F7F7F', '#3A3A3A'],
  Custom:     null
};
export const PRESET_NAMES = Object.keys(COLOR_PRESETS);

export const PATTERNS = ['checker', 'checker3', 'rows', 'cols', 'compgrad', 'soft', 'tone', 'outline', 'gradient', 'solid', 'bars', 'grayramp', 'compimg'];
/** Projection screens: patterns made for projector alignment (no LED cabinets). */
export const PROJ_PATTERNS = ['projgrid', 'projblend', 'projfocus'];
/** Patterns offered for a projection screen (projection patterns first, then the ones that make sense without cabinets). */
export const PROJ_PATTERN_LIST = [...PROJ_PATTERNS, 'compimg', 'gradient', 'grayramp', 'bars', 'solid'];
const LED_ONLY_PATTERNS = ['checker', 'checker3', 'rows', 'cols', 'compgrad', 'soft', 'tone', 'outline'];
/** A projection screen keeps a projection pattern: LED-only patterns are replaced once (pmig), later choices are kept. */
export function projPatternFix(s) {
  if (!s || s.kind !== 'proj' || s.pmig) return;
  if (!s.pattern || LED_ONLY_PATTERNS.includes(s.pattern)) s.pattern = 'projgrid';
  s.pmig = 1;
}
/** Patterns that read the project-wide composition gradient (bitmap depends on the surface position). */
export const COMP_PATTERNS = ['compgrad'];

// ------------------------------------------------------------------ composition gradient (spans several screens)
// Premium palettes: smooth, saturated enough for LED, never garish.
export const GRADIENT_PRESETS = {
  Aurora:      ['#00E0C6', '#2F6BFF', '#9B3DFF'],
  Nocturne:    ['#0E2A6B', '#2F5BD8', '#9CC0FF'],
  Ember:       ['#FF2E3A', '#FF7A1A', '#FFC85C'],
  Sunset:      ['#5B2A86', '#E0457B', '#FFA062'],
  Ultraviolet: ['#2A0C7A', '#7A1FD1', '#F22FA5'],
  Lagoon:      ['#003F6B', '#008FB3', '#3FE0D0'],
  Champagne:   ['#3B2E22', '#B08D57', '#F3E3C3'],
  Silver:      ['#22262D', '#7E8794', '#E8EBEF'],
  RoseGold:    ['#5E2340', '#D0857F', '#F7D9CB'],
  Emerald:     ['#003D2E', '#00A37A', '#B8F5C8'],
  Neon:        ['#FF00CE', '#7A3DFF', '#00F0FF'],
  Spectrum:    ['#FF2D2D', '#FF9F1C', '#F5F52A', '#2BE36B', '#22B5FF', '#8B3DFF']
};
export function newGradient(props = {}) {
  return deepAssign({
    preset: 'Aurora',
    stops: GRADIENT_PRESETS.Aurora.map((c, i, a) => ({ c, p: a.length > 1 ? i / (a.length - 1) : 0 })),
    type: 'linear',          // linear | radial
    angle: 0,                // degrees, 0 = left → right, 90 = top → bottom
    cx: 0.5, cy: 0.5,        // radial centre (fraction of the extent)
    extent: 'surfaces',      // surfaces (bounding box of the visible screens) | comp (whole composition)
    vary: 18,                // ° of hue spread used by "Répartir" (per-screen offsets inside the gradient)
    sym: false               // symmetry: linear gradient mirrored around the middle of the extent (centre → edges)
  }, props);
}
export function gradientFromPreset(name, g = {}) {
  const cols = GRADIENT_PRESETS[name];
  if (!cols) return g;
  return { ...g, preset: name, stops: cols.map((c, i) => ({ c, p: cols.length > 1 ? i / (cols.length - 1) : 0 })) };
}
/** Sorted stops, at least one. */
export function gradStops(g) {
  const st = ((g && g.stops) || []).filter((x) => x && x.c).map((x) => ({ c: x.c, p: clamp(toNum(x.p, 0), 0, 1) })).sort((a, b) => a.p - b.p);
  return st.length ? st : [{ c: '#FFFFFF', p: 0 }];
}
/** Colour of the gradient at t (0..1). */
export function gradColor(g, t, hue = 0) {
  const st = gradStops(g);
  t = clamp(t, 0, 1);
  let c;
  if (t <= st[0].p) c = st[0].c;
  else if (t >= st[st.length - 1].p) c = st[st.length - 1].c;
  else {
    let i = 0; while (i < st.length - 1 && t > st[i + 1].p) i++;
    const a = st[i], b = st[i + 1];
    c = mix(a.c, b.c, b.p > a.p ? (t - a.p) / (b.p - a.p) : 0);
  }
  return hueShift(c, hue);
}
/** Area the composition gradient is stretched over. */
export function gradExtent(p) {
  const g = p.gradient || newGradient();
  if (g.extent === 'comp') return { x: 0, y: 0, w: p.composition.w, h: p.composition.h };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of p.surfaces) {
    if (s.visible === false) continue;
    const r = ((s.comp.rot % 360) + 360) % 360, sw = r === 90 || r === 270;
    const cz = compSize(s), w = sw ? cz.h : cz.w, h = sw ? cz.w : cz.h;
    x0 = Math.min(x0, s.comp.x); y0 = Math.min(y0, s.comp.y); x1 = Math.max(x1, s.comp.x + w); y1 = Math.max(y1, s.comp.y + h);
  }
  if (!Number.isFinite(x0)) return { x: 0, y: 0, w: p.composition.w, h: p.composition.h };
  return { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) };
}
/** Linear gradient line (two comp points) or radial circle covering the extent. */
export function gradGeometry(g, ext) {
  if (g.type === 'radial') {
    const cx = ext.x + ext.w * toNum(g.cx, 0.5), cy = ext.y + ext.h * toNum(g.cy, 0.5);
    const r = Math.max(...[[ext.x, ext.y], [ext.x + ext.w, ext.y], [ext.x, ext.y + ext.h], [ext.x + ext.w, ext.y + ext.h]].map(([x, y]) => Math.hypot(x - cx, y - cy)));
    return { type: 'radial', cx, cy, r: Math.max(1, r) };
  }
  const a = toNum(g.angle, 0) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a);
  const cx = ext.x + ext.w / 2, cy = ext.y + ext.h / 2;
  const half = (Math.abs(dx) * ext.w + Math.abs(dy) * ext.h) / 2;
  return { type: 'linear', x0: cx - dx * half, y0: cy - dy * half, x1: cx + dx * half, y1: cy + dy * half };
}
/** t (0..1) of a composition point (symmetric gradient: 0 in the middle, 1 at both ends). */
export function gradT(geo, x, y, g = null) {
  if (geo.type === 'radial') return Math.hypot(x - geo.cx, y - geo.cy) / geo.r;
  const vx = geo.x1 - geo.x0, vy = geo.y1 - geo.y0, L2 = vx * vx + vy * vy || 1;
  const t = ((x - geo.x0) * vx + (y - geo.y0) * vy) / L2;
  return g && g.sym ? Math.abs(2 * t - 1) : t;
}
/** Stops along the gradient line (a symmetric gradient is mirrored: stop p → (1 − p) / 2 and (1 + p) / 2). */
export function gradLineStops(g) {
  const st = gradStops(g);
  if (!g || !g.sym || g.type === 'radial') return st;
  return [...st.map((x) => ({ c: x.c, p: (1 - x.p) / 2 })), ...st.map((x) => ({ c: x.c, p: (1 + x.p) / 2 }))].sort((a, b) => a.p - b.p);
}
/**
 * Symmetry groups of screens around the middle axis of their bounding box (axis 'v' = vertical axis, left ↔ right;
 * 'h' = horizontal axis, top ↔ bottom). Screens at the same distance from the axis (and the same height / column)
 * share a group. Groups ordered from the axis outwards.
 */
export function symmetryGroups(surfaces, axis = 'v') {
  const items = surfaces.map((s) => { const [x, y] = surfaceToComp(s, s.w / 2, s.h / 2); const r = ((s.comp.rot % 360) + 360) % 360, sw = r === 90 || r === 270; const cz = compSize(s); return { s, x, y, w: sw ? cz.h : cz.w, h: sw ? cz.w : cz.h }; });
  if (!items.length) return [];
  const minX = Math.min(...items.map((i) => i.x - i.w / 2)), maxX = Math.max(...items.map((i) => i.x + i.w / 2));
  const minY = Math.min(...items.map((i) => i.y - i.h / 2)), maxY = Math.max(...items.map((i) => i.y + i.h / 2));
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const tol = Math.max(8, (axis === 'v' ? maxX - minX : maxY - minY) * 0.03);
  const tolO = Math.max(8, (axis === 'v' ? maxY - minY : maxX - minX) * 0.06);
  const groups = [];
  for (const it of items) {
    const d = axis === 'v' ? Math.abs(it.x - cx) : Math.abs(it.y - cy);
    const o = axis === 'v' ? it.y : it.x;                    // position along the axis must match too
    const gp = groups.find((g) => Math.abs(g.d - d) <= tol && Math.abs(g.o - o) <= tolO);
    if (gp) gp.items.push(it.s); else groups.push({ d, o, items: [it.s] });
  }
  return groups.sort((a, b) => a.d - b.d || a.o - b.o).map((g) => g.items);
}
/** Surface pixel (local) → composition pixel (Input Selection placement, rotation / mirror). */
/**
 * v1.50.316 — composition pixels vs LED pixels. A screen with non-square pixels (open cabinets: 3.9 × 7.8 mm) keeps its
 * REAL proportions in the composition, in square pixels at its finest pitch: 256 × 64 LED px of 1 × 0.5 m take 256 × 128
 * composition px. The outputs (and the cabling) stay in LED pixels: the slices squash the picture back. Stored on the
 * screen's placement (s.comp.sx / sy, recomputed by fixCompScale) so every composition helper reads it without the project.
 */
export function pixelRatioOf(s) {
  const pn = s && s.kind !== 'proj' ? s.panel : null;
  if (!pn || !(pn.cabW > 0 && pn.cabH > 0 && pn.pxW > 0 && pn.pxH > 0)) return 1;
  const a = (pn.cabW / pn.pxW) / (pn.cabH / pn.pxH);                // width / height of one LED pixel
  return Math.abs(a - 1) < 0.02 ? 1 : a;
}
export function compScale(s) {
  const c = s && s.comp; const sx = c && c.sx > 0 ? +c.sx : 1, sy = c && c.sy > 0 ? +c.sy : 1;
  return { sx, sy };
}
/** Size of a screen in the composition (before its rotation): LED px × compScale, rounded. */
export function compSize(s) { const { sx, sy } = compScale(s); return { w: Math.max(1, Math.round(s.w * sx)), h: Math.max(1, Math.round(s.h * sy)) }; }
/** Recomputes s.comp.sx / sy of every screen from its cabinet (p.composition.physPx on) — tall pixels stretch the height,
 *  wide pixels the width. Off (older projects until switched): LED pixels as before. */
export function fixCompScale(p) {
  const on = !(p.composition && p.composition.physPx === false);   // v1.50.317: always on (real proportions in the composition)
  for (const s of p.surfaces || []) {
    if (!s.comp) continue;
    const a = on ? pixelRatioOf(s) : 1;
    if (a === 1) { delete s.comp.sx; delete s.comp.sy; continue; }
    s.comp.sx = a > 1 ? Math.round(a * 10000) / 10000 : 1;
    s.comp.sy = a < 1 ? Math.round(1 / a * 10000) / 10000 : 1;
  }
}
/**
 * v1.50.317: in the OUTPUTS a screen with non-square pixels is sent either in LED pixels (default: picture squashed, one
 * output pixel per LED pixel) or at its composition size (s.pxMode 'real': slices scaled ×2 in height, like the
 * composition). Gives the slices of such screens their scaled output size when they have none.
 */
export function applyOutPxMode(p) {
  for (const s of p.surfaces || []) {
    if (s.pxMode !== 'real') continue;
    const { sx, sy } = compScale(s); if (sx === 1 && sy === 1) continue;
    for (const sl of p.slices || []) if (sl.surfaceId === s.id && !(sl.ow > 0 || sl.oh > 0)) { sl.ow = Math.round(sl.src.w * sx); sl.oh = Math.round(sl.src.h * sy); }
  }
}
/** v1.50.317: screens that overlap in the composition after growing are pushed down (from the top), the composition grows. */
export function pushApartComp(p) {
  const box = (s) => { const r = ((s.comp.rot % 360) + 360) % 360, sw = r === 90 || r === 270, c = compSize(s); return { x: s.comp.x, y: s.comp.y, w: sw ? c.h : c.w, h: sw ? c.w : c.h }; };
  const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const list = (p.surfaces || []).filter((x) => !x.noComp && x.comp).sort((a, b) => a.comp.y - b.comp.y || a.comp.x - b.comp.x);
  const done = [];
  for (const s of list) {
    let b = box(s), guard = 0;
    while (guard++ < 200) { const hit = done.filter((q) => ov(q, b)); if (!hit.length) break; s.comp.y = Math.max(...hit.map((q) => q.y + q.h)); b = box(s); }
    done.push(b);
  }
  if (done.length) { const mw = Math.max(...done.map((b) => b.x + b.w)), mh = Math.max(...done.map((b) => b.y + b.h)); if (mw > p.composition.w) p.composition.w = Math.ceil(mw); if (mh > p.composition.h) p.composition.h = Math.ceil(mh); }
}
/** v1.50.317: slices that overlap in an output after a size change are pushed down (from the top). */
export function pushApartOutput(p, outId) {
  const list = (p.slices || []).filter((sl) => sl.out === outId).sort((a, b) => a.y - b.y || a.x - b.x);
  const ov = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  const done = [];
  for (const sl of list) {
    const d = sliceDims(sl); let b = { x: sl.x, y: sl.y, w: d.dw, h: d.dh }, guard = 0;
    while (guard++ < 200) { const hit = done.filter((q) => ov(q, b)); if (!hit.length) break; sl.y = Math.round(Math.max(...hit.map((q) => q.y + q.h))); b = { ...b, y: sl.y }; }
    done.push(b);
  }
}
/** Does the project have screens whose composition size differs from their LED pixels (or would, with physPx on)? */
export function hasNonSquarePx(p) { return (p.surfaces || []).some((s) => pixelRatioOf(s) !== 1); }
export function surfaceToComp(s, lx, ly) {
  const r = ((s.comp.rot % 360) + 360) % 360, sw = r === 90 || r === 270;
  const { sx, sy } = compScale(s), cw = s.w * sx, ch = s.h * sy;
  const bw = sw ? ch : cw, bh = sw ? cw : ch;
  let x = (lx - s.w / 2) * sx, y = (ly - s.h / 2) * sy;
  if (s.comp.flip) x = -x;
  const a = r * Math.PI / 180, ca = Math.round(Math.cos(a) * 1e6) / 1e6, sa = Math.round(Math.sin(a) * 1e6) / 1e6;
  return [s.comp.x + bw / 2 + x * ca - y * sa, s.comp.y + bh / 2 + x * sa + y * ca];
}

// ------------------------------------------------------------------ "looks": coherent style bundles (applied to the project or a selection)
export const STYLE_LOOKS = {
  technical: {},   // = defaultStyle()
  premium: {
    grid: true, gridOpacity: 0.28, gridColor: '#FFFFFF', gridDashed: false, gridWidth: 1, tileX: false,
    diagonals: false, circle: true, circleSize: 0.92, cornerCircles: false, axis: false,
    border: true, borderColor: '#FFFFFF', borderWidth: 2, cornerMarkers: false,
    guideColor: '#FFFFFF', guideOpacity: 0.35, guideDash: 0, guideWidth: 1,
    labelShape: 'rect', fontFamily: 'Avenir Next', textStroke: false, shapeFill: '#000000', shapeOpacity: 0.5, shapeBorder: '#FFFFFF', shapeBorderWidth: 1,
    numbering: 'none'
  },
  minimal: {
    grid: true, gridOpacity: 0.16, gridDashed: false, gridWidth: 1, tileX: false,
    diagonals: false, circle: false, cornerCircles: false, axis: false, border: true, borderWidth: 1, borderColor: '#FFFFFF', cornerMarkers: false,
    labelShape: 'none', showName: true, showSize: true, showPhysical: false, fontFamily: 'Helvetica', textStroke: false, numbering: 'none'
  },
  duotone: {
    grid: true, gridOpacity: 0.22, gridColor: '#FFFFFF', gridDashed: false, gridWidth: 1, tileX: false, tileMarks: 'plus', tileMarkOpacity: 0.45,
    diagonals: false, circle: true, circleSize: 0.85, cornerCircles: false, axis: false, outerCircles: false,
    border: true, borderColor: '#FFFFFF', borderWidth: 2, cornerMarkers: false,
    guideColor: '#FFFFFF', guideOpacity: 0.3, guideDash: 0, guideWidth: 1,
    labelShape: 'rect', fontFamily: 'Avenir Next', textStroke: false, shapeFill: '#000000', shapeOpacity: 0.45, numbering: 'none'
  },
  bright: {
    grid: true, gridOpacity: 0.9, gridColor: '#000000', gridDashed: false, gridWidth: 2, tileX: false, tileMarks: 'cross', tileMarkOpacity: 0.8,
    diagonals: false, circle: true, circleSize: 0.9, cornerCircles: false, axis: true, outerCircles: false,
    border: true, borderColor: '#000000', borderWidth: 3, cornerMarkers: true, cornerMarkerColor: '#000000',
    guideColor: '#000000', guideOpacity: 0.7, guideDash: 0, guideWidth: 1.5,
    labelShape: 'rect', fontFamily: 'Helvetica', textStroke: false, textColor: '#FFFFFF', shapeFill: '#000000', shapeOpacity: 0.85, numbering: 'colrow', numberingOpacity: 0.7
  },
  blueprint: {
    grid: true, gridOpacity: 0.7, gridColor: '#FFFFFF', gridDashed: false, gridWidth: 1, tileX: false,
    diagonals: true, circle: true, circleSize: 0.9, cornerCircles: true, axis: true, border: true, borderColor: '#FFFFFF', borderWidth: 2,
    tileMarks: 'cross', tileMarkOpacity: 0.5, outerCircles: true,
    cornerMarkers: true, cornerMarkerColor: '#FFFFFF', guideColor: '#FFFFFF', guideOpacity: 0.45, guideDash: 6, guideWidth: 1,
    labelShape: 'rect', fontFamily: 'DIN Alternate', textStroke: false, shapeFill: '#000000', shapeOpacity: 0.6, numbering: 'colrow', numberingOpacity: 0.55
  }
};
/** Style keys a look sets (reset to defaults for the technical look). */
export function lookValues(name) {
  const d = defaultStyle();
  if (name === 'technical') {
    const keys = new Set(Object.values(STYLE_LOOKS).flatMap((o) => Object.keys(o)));
    return Object.fromEntries([...keys].map((k) => [k, d[k]]));
  }
  return { ...(STYLE_LOOKS[name] || {}) };
}

// ------------------------------------------------------------------ logos (library + placements)
export const LOGO_POSITIONS = ['tl', 't', 'tr', 'l', 'c', 'r', 'bl', 'b', 'br'];
export function newLogoSlot(props = {}) {
  return { id: uid('lgs'), logo: '', pos: 'br', size: 0.16, max: 400, opacity: 0.9, margin: 0.035, offY: 0, mono: false, ...props };   // logo '' = first logo of the library
}
/** Live source of a screen: { key: 'ndi:<name>' | 'dev:<id>', mode: 'full' (own source) | 'comp' (its Input Selection of the composition input) } or null. */
export const MEDIA_OK = { fn: null };
export function liveSourceOf(p, s) {
  const src = (s.stage && s.stage.src) || 'auto';
  if (src.startsWith('ndi:') || src.startsWith('dev:')) return { key: src, mode: 'full' };
  // v1.50.307: « Noir » of the Diffusion window — every screen fed from auto shows black (not saved as a choice of source)
  if (src === 'auto' && p.stage && p.stage.video && p.stage.video.black) return { key: 'med:__black', mode: 'full' };
  // content playing (v1.50.159): each screen reads its zone of one of the content's media (feed mapping); unmapped → pattern
  const ct = activeContent(p);
  if (ct && src === 'auto') {
    // v1.50.311: a media not there (file missing on this computer, unreadable, still being converted) leaves the screen on
    // its test pattern instead of black — MEDIA_OK is set by the app (no hook: every media counts as there)
    const ok = (id) => !MEDIA_OK.fn || MEDIA_OK.fn(id);
    if (needsMix(ct, ct.map[s.id])) {   // several media / opacity / letterbox: composed per screen
      if (stackOf(ct, ct.map[s.id]).some((q) => !q.hide && ok(q.layer))) return { key: 'med:__mix:' + s.id, mode: 'full' };
      return null;
    }
    const z = contentZoneOf(p, ct, s);
    return z && ok(z.layer) ? { key: 'med:' + z.layer, mode: 'feed', feed: z } : null;
  }
  const c = p.stage && p.stage.video && p.stage.video.comp;
  if (src === 'auto' && c) return { key: c.startsWith('ndi:') || c.startsWith('dev:') || c.startsWith('med:') ? c : 'dev:' + c, mode: 'comp' };   // med: test file (image / video) at the composition size
  return null;
}
// ------------------------------------------------------------------ contents (v1.50.159): several media played together,
// each screen mapped to a zone of one of them (feed mapping). p.stage.video.contents = [{ id, name, note, layers: [{ id, path,
// file, name, w, h, kind }], map: { [surfaceId]: { layer, x, y, w, h, rot, flip } } }]; p.stage.video.content = id playing.
export function activeContent(p) {
  const v = p && p.stage && p.stage.video; if (!v || !v.content || !Array.isArray(v.contents)) return null;
  return v.contents.find((c) => c.id === v.content) || null;
}
export function newContent(props = {}) { return { id: uid('ct'), name: '', note: '', layers: [], map: {}, ...props }; }
export function normalizeContent(c) {
  const o = newContent(c || {});
  o.layers = (Array.isArray(o.layers) ? o.layers : []).filter((l) => l && l.id).map((l) => ({ id: String(l.id), path: String(l.path || ''), file: String(l.file || ''), name: String(l.name || l.file || ''), w: Math.max(0, Math.round(+l.w || 0)), h: Math.max(0, Math.round(+l.h || 0)), kind: l.kind === 'image' ? 'image' : 'video', ...(l.mime ? { mime: String(l.mime) } : {}), ...(l.cl ? { cl: String(l.cl) } : {}) }));
  const ids = new Set(o.layers.map((l) => l.id)), map = {};
  // v1.50.307: a screen may stack several media (Diffusion window): the entry is the bottom one, over = the ones above
  // (bottom → top), each with its opacity (op, 0..1) and hidden flag
  const one = (m) => ({ layer: m.layer, x: +m.x || 0, y: +m.y || 0, w: Math.max(1, +m.w || 1), h: Math.max(1, +m.h || 1), rot: [0, 90, 180, 270].includes(+m.rot) ? +m.rot : 0, flip: !!m.flip, ...(m.op != null && +m.op < 1 ? { op: Math.max(0, +m.op || 0) } : {}), ...(m.hide ? { hide: true } : {}) });
  for (const [sid, m] of Object.entries(o.map && typeof o.map === 'object' ? o.map : {})) {
    if (m && m.off) { map[sid] = { layer: '', off: true }; continue; }
    if (!m || !ids.has(m.layer)) continue;
    const over = Array.isArray(m.over) ? m.over.filter((q) => q && ids.has(q.layer)).map(one) : [];
    map[sid] = { ...one(m), ...(over.length ? { over } : {}) };
  }
  o.map = map; o.name = String(o.name || ''); o.note = String(o.note || '');
  return o;
}
/** Zone of a screen in a composition-sized media: its place in the composition (size in composition pixels, rotation, mirror). */
export function compZoneOf(s) {
  const r = ((s.comp.rot % 360) + 360) % 360, sw = r === 90 || r === 270;
  const cz = compSize(s);
  return { x: s.comp.x, y: s.comp.y, w: sw ? cz.h : cz.w, h: sw ? cz.w : cz.h, rot: r, flip: !!s.comp.flip };
}
/**
 * Zone of a screen in a Content Layout media (v1.50.163): the media's zone that takes the screen (by the screen itself, or a
 * free rectangle of the composition holding its centre), carried into media px. Follows the layout and the composition
 * live. → { x, y, w, h, rot, flip, mw, mh } or null.  Media placement: m = C_media + scale · R_cw(rot) · (c − C_src).
 */
export function clFeedOf(p, media, s) {
  if (!media || !Array.isArray(media.zones) || s.noComp) return null;
  const Z = compZoneOf(s), cx = Z.x + Z.w / 2, cy = Z.y + Z.h / 2;
  const box = (sf) => compZoneOf(sf);
  let z = media.zones.find((q) => q.surfaceId === s.id);
  if (!z) z = media.zones.find((q) => !q.surfaceId && q.rect && cx >= q.rect.x && cx <= q.rect.x + q.rect.w && cy >= q.rect.y && cy <= q.rect.y + q.rect.h);
  if (!z) return null;
  let src;
  if (z.surfaceId) { const sf = (p.surfaces || []).find((x) => x.id === z.surfaceId); if (!sf) return null; src = box(sf); } else src = z.rect;
  const r = ((+z.rot || 0) % 360 + 360) % 360, k = +z.scale > 0 ? +z.scale : 1, turned = r === 90 || r === 270;
  const bw = (turned ? src.h : src.w) * k, bh = (turned ? src.w : src.h) * k;
  const Csx = src.x + src.w / 2, Csy = src.y + src.h / 2, Cmx = (+z.x || 0) + bw / 2, Cmy = (+z.y || 0) + bh / 2;
  const c = Math.round(Math.cos(r * Math.PI / 180)), sn = Math.round(Math.sin(r * Math.PI / 180));
  const f = (px, py) => { const dx = px - Csx, dy = py - Csy; return [Cmx + k * (dx * c - dy * sn), Cmy + k * (dx * sn + dy * c)]; };
  const pts = [f(Z.x, Z.y), f(Z.x + Z.w, Z.y), f(Z.x, Z.y + Z.h), f(Z.x + Z.w, Z.y + Z.h)];
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  return { x: x0, y: y0, w: Math.max(...xs) - x0, h: Math.max(...ys) - y0, rot: (Z.rot + r) % 360, flip: Z.flip, mw: media.w, mh: media.h };
}
/**
 * Zone a screen shows in a content: its own mapping (mapping editor) on a media of its own, else the zone of a media linked
 * to a Content Layout media (L.cl). → { layer, x, y, w, h, rot, flip, mw, mh, cl? } or null.
 */
export function contentZoneOf(p, ct, s) {
  const m = ct.map[s.id], L = m && ct.layers.find((x) => x.id === m.layer);
  if (m && m.off) return null;                                    // forced to its test pattern
  if (L && !L.cl && L.w && L.h) return { layer: L.id, x: +m.x || 0, y: +m.y || 0, w: +m.w || L.w, h: +m.h || L.h, rot: +m.rot || 0, flip: !!m.flip, mw: L.w, mh: L.h };
  for (const L2 of ct.layers) {
    if (!L2.cl) continue;
    const media = (p.contents || []).find((x) => x.id === L2.cl);
    const f = clFeedOf(p, media, s);
    if (f) return { layer: L2.id, cl: L2.cl, ...f };
  }
  return null;
}
/** Media stacked on a screen (v1.50.307), bottom → top: [{ layer, x, y, w, h, rot, flip, op?, hide? }] (own media only, not Content Layout links). */
export function stackOf(ct, m) {
  if (!ct || !m || m.off || !m.layer) return [];
  const ok = (q) => { const L = ct.layers.find((x) => x.id === q.layer); return L && !L.cl; };
  const { over, ...base } = m;
  return [base, ...(Array.isArray(over) ? over : [])].filter(ok);
}
/** A screen needs its own composed picture: several media shown, an opacity, the bottom one hidden, or a zone outside its media (letterbox). */
export function needsMix(ct, m) {
  const st = stackOf(ct, m); if (!st.length) return false;
  const vis = st.filter((q) => !q.hide);
  if (vis.length !== 1 || vis[0] !== st[0]) return true;
  const q = vis[0], L = ct.layers.find((x) => x.id === q.layer);
  if (q.op != null && q.op < 0.999) return true;
  return !!(L && L.w && (q.x < -0.5 || q.y < -0.5 || q.x + q.w > L.w + 0.5 || q.y + q.h > L.h + 0.5));
}
/** Every screen's zone in a content (manual mapping + Content Layout links): { [surfaceId]: zone }. */
export function contentMapOf(p, ct) {
  const out = {};
  for (const s of p.surfaces || []) { if (s.visible === false) continue; const z = contentZoneOf(p, ct, s); if (z) out[s.id] = z; }
  return out;
}
/** Default mapping of a new media: composition-sized → every screen of the composition on its place; screen-sized → that screen. */
export function autoMapLayer(p, ct, L, { force = false } = {}) {
  if (!L.w || !L.h) return 0;
  let n = 0;
  const free = (s) => force || !ct.map[s.id];
  if (L.w === p.composition.w && L.h === p.composition.h) {
    for (const s of p.surfaces) if (s.visible !== false && !s.noComp && free(s)) { ct.map[s.id] = { layer: L.id, ...compZoneOf(s) }; n++; }
  } else {
    for (const s of p.surfaces) if (s.visible !== false && s.w === L.w && s.h === L.h && free(s)) { ct.map[s.id] = { layer: L.id, x: 0, y: 0, w: L.w, h: L.h, rot: 0, flip: false }; n++; }
  }
  return n;
}
/** NDI source names the project needs (composition input + per-screen sources). */
export function ndiNamesOf(p) {
  const n = new Set();
  for (const s of p.surfaces) { const l = liveSourceOf(p, s); if (l && l.key.startsWith('ndi:')) n.add(l.key.slice(4)); }
  return [...n];
}

/** Per-screen hue offsets inside the composition gradient: neighbours alternate (+/-), amplitude amp (°). */
export function spreadHues(n, amp) {
  const seq = [0, 1, -1, 0.5, -0.5, 0.75, -0.75, 0.25, -0.25];
  return Array.from({ length: n }, (_, i) => Math.round(seq[i % seq.length] * amp));
}
/** Surfaces ordered as read in the composition (rows top → bottom, then left → right). */
export function compReadingOrder(p, surfaces) {
  const c = (s) => { const [x, y] = surfaceToComp(s, s.w / 2, s.h / 2); return { s, x, y, h: Math.min(s.w, s.h) }; };
  const items = surfaces.map(c).sort((a, b) => a.y - b.y);
  const rows = [];
  for (const it of items) { const r = rows.find((rw) => Math.abs(rw.y - it.y) < Math.max(rw.h, it.h) / 2); if (r) r.items.push(it); else rows.push({ y: it.y, h: it.h, items: [it] }); }
  return rows.flatMap((r) => r.items.sort((a, b) => a.x - b.x).map((it) => it.s));
}

// ------------------------------------------------------------------ text zones (per screen or for all)
export const TEXT_TOKENS = ['{name}', '{w}', '{h}', '{size}', '{pitch}', '{group}', '{cols}', '{rows}', '{tiles}', '{project}'];
export function newTextSlot(props = {}) {
  return { id: uid('txt'), text: '{name}', pos: 't', size: 0.08, max: 160, color: '#FFFFFF', font: '', bold: true, opacity: 1, offY: 0,
    bg: false, bgColor: '#000000', bgOpacity: 0.55, stroke: false, ...props };
}
/** Text of a zone with its tokens replaced for this screen. */
export function formatSurfaceText(tpl, p, s) {
  const ti = tileInfo(s);
  const virt = (s.virtual || []).length;
  return String(tpl || '')
    .replace(/\{name\}/g, s.name || '')
    .replace(/\{w\}/g, s.w).replace(/\{h\}/g, s.h)
    .replace(/\{size\}/g, physicalSize(s) || '')
    .replace(/\{pitch\}/g, s.pitch ? String(s.pitch).replace('.', ',') + ' mm' : '')
    .replace(/\{group\}/g, s.group || '')
    .replace(/\{cols\}/g, ti.cols).replace(/\{rows\}/g, ti.rows)
    .replace(/\{tiles\}/g, ti.cols * ti.rows - virt)
    .replace(/\{project\}/g, (p && p.name) || '');
}

/** Logo of a slot ('' = first of the library). */
export function slotLogo(p, slot) {
  const L = p.logos || [];
  return slot.logo ? L.find((l) => l.id === slot.logo) : L[0];
}

// ------------------------------------------------------------------ LED processing / panels (editable defaults)
// portPx = max pixels per 1G port at 60 Hz 8-bit (manufacturer nominal values, adjust per show).
/**
 * Processors: pixels one 1G port carries, by frame rate and bit depth, from the makers' data sheets.
 *  nova  : px = 0.95 Gbit/s ÷ (bits per pixel × fps)  — NovaStar MX20 sheet: 24 (8 bit), 48 (10 bit, Armor cards),
 *          32 (10 bit, A10s Pro). 12 bit = 10 bit on Armor cards (MX40 Pro sheet: 325 000 px in 10 / 12 bit); A10s Pro 12 bit estimated.
 *  scale : px = base × (fps0 / fps) × bits[bitDepth] — Brompton Tessera table (525k 8 / 420k 10 / 350k 12 bit at 60 fps),
 *          Megapixel HELIOS (485k at 50 Hz 12 bit, other depths estimated), Colorlight (650k at 60 Hz 8 bit).
 *  chain : most cabinets in one data chain (Brompton: 50).  est: which bit depths are estimated.
 */
export const PROCESSORS = {
  NovaStar:     { label: 'NovaStar — cartes Armor (A5s / A7s / A8s / A10s Plus…)', portsPerProc: 16, cap: { kind: 'nova', bpp: { 8: 24, 10: 48, 12: 48 } }, est: [], src: 'NovaStar MX20 Specifications V1.4.1 ; MX40 Pro Specifications V1.1.0 (10 / 12 bit à 60 Hz : 325 000 px / port)' },
  NovaStarA10sPro: { label: 'NovaStar — A10s Pro (10 bit renforcé)', portsPerProc: 16, cap: { kind: 'nova', bpp: { 8: 24, 10: 32, 12: 38.4 } }, est: [12], src: 'NovaStar MX20 Specifications V1.4.1' },
  NovaStar5G:   { label: 'NovaStar COEX 5G (CA50E / CA50C / XA50)', portsPerProc: 16, cap: { kind: 'scale', base: 2592000, fps0: 60, bits: { 8: 1, 10: 0.8, 12: 2 / 3 } }, est: [], src: 'NovaStar CX80 Pro / MX6000 Pro Specifications (2 592 000 px / port 5G à 60 Hz 8 bit, 2 073 000 en 10 bit, 1 728 000 en 12 bit)' },
  Brompton:     { label: 'Brompton Tessera (sortie 1G)', portsPerProc: 40, cap: { kind: 'scale', base: 525000, fps0: 60, bits: { 8: 1, 10: 0.8, 12: 2 / 3 } }, chain: 50, est: [], src: 'Brompton Tessera — High Frame Rate' },
  Megapixel:    { label: 'Megapixel HELIOS (port 1G)', portsPerProc: 48, cap: { kind: 'scale', base: 485000, fps0: 50, bits: { 8: 1.5, 10: 1.2, 12: 1 } }, est: [8, 10], src: 'Megapixel — HELIOS System Capacity Basics' },
  Colorlight:   { label: 'Colorlight (port 1G)', portsPerProc: 16, cap: { kind: 'scale', base: 650000, fps0: 60, bits: { 8: 1, 10: 0.8, 12: 2 / 3 } }, est: [10, 12], src: 'Colorlight (650k px / port à 60 Hz 8 bit)' },
  Generic:      { label: 'Générique (650k px / port, 8 bit 60 Hz)', portsPerProc: 16, cap: { kind: 'scale', base: 655360, fps0: 60, bits: { 8: 1, 10: 0.8, 12: 2 / 3 } }, est: [8, 10, 12], src: '' },
  Custom:       null
};
/**
 * Processor references (v1.50.190): ports and limits from the makers' data sheets (src). family = PROCESSORS key used for
 * the capacity per port. eth = 1G copper outputs. fibre (when the unit has it): n 10G outputs, the converter that gives
 * the copper ports back near the screen, ports = 1G ports available in fibre mode (whole unit), per = ports per converter.
 * maxPx = load capacity of the unit (pixels, 8 bit 60 Hz). verify: figure not confirmed by a data sheet.
 */
export const PROC_REFS = [
  { id: "nova-mx40pro", brand: "NovaStar", model: "MX40 Pro", family: 'NovaStar', eth: 20, maxPx: 9000000, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 20, per: 10, copy: true, ports40: 40 }, src: "MX40 Pro Specifications V1.5.1 (20 × 1G, 4 × 10G, 9 M px ; mode 20 ports : OPT1 = ports 1–10, OPT2 = 11–20, OPT3/4 copie ; mode 40 ports : 4 × 10 ports)", inputs: "HDMI 2.0×3; DP 1.2; 12G-SDI", maxW: 8192, maxH: 8192, inSrc: "MX40 Pro Specifications V1.1.0 (entrées : 3 × HDMI 2.0, DP 1.2, 12G-SDI ; largeur / hauteur max 8192)" },
  { id: "nova-mx30", brand: "NovaStar", model: "MX30", family: 'NovaStar', eth: 10, maxPx: 6500000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 10, per: 10, copy: true }, src: "MX30 Specifications V1.5.1 (10 × 1G, OPT1 = ports 1–10, OPT2 copie, 6,5 M px)", inputs: "HDMI 2.0; HDMI 1.4; DP 1.1; 3G-SDI×2", maxW: 8192, maxH: 7680, inSrc: "MX30 Specifications V1.5.1 (HDMI 2.0 8192 × 1080 / 1080 × 7680 ; HDMI 1.4 et DP 1.1 4096 ; 2 × 3G-SDI)" },
  { id: "nova-mx20", brand: "NovaStar", model: "MX20", family: 'NovaStar', eth: 6, maxPx: 3900000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 6, per: 10, copy: true }, src: "MX20 Specifications V1.4.0 (6 × 1G, OPT2 copie d'OPT1, 3,9 M px)" },
  { id: "nova-mx2000pro-4x10g", brand: "NovaStar", model: "MX2000 Pro · carte MX_4x10G_Fiber", family: 'NovaStar', eth: 0, maxPx: 26388880, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 40, per: 10, only: true }, src: "MX2000 Pro Specifications V1.0.0 (carte 4 × 10G = 40 ports de 659 722 px ; 2 cartes, 35,38 M px max pour l'appareil)", note: "Châssis modulaire : un processeur par carte de sortie. Deux cartes chargées ensemble ne dépassent pas 35,38 M px." },
  { id: "nova-mx6000pro-4x10g", brand: "NovaStar", model: "MX6000 Pro · carte MX_4x10G_Fiber", family: 'NovaStar', eth: 0, maxPx: 26388880, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 40, per: 10, only: true }, src: "MX6000 Pro Specifications V1.0.0 (carte 4 × 10G = 40 ports de 659 722 px ; 8 cartes, 141 M px max)", note: "Châssis modulaire : un processeur par carte de sortie. Ne pas mélanger cartes 1G et 5G." },
  { id: "nova-mx6000pro-1x40g", brand: "NovaStar", model: "MX6000 Pro · carte CX_1x40G_Fiber (5G)", family: 'NovaStar5G', eth: 0, maxPx: 20736000, fibre: { n: 1, conv: "Convertisseur fibre 40G NovaStar", ports: 8, per: 8, only: true }, verify: true, src: "MX6000 Pro Specifications V1.0.0 (carte 1 × 40G = 8 ports 5G de 2 592 000 px)", note: "Ports 5G (cartes de réception CA50E / CA50C / XA50). Nom du convertisseur 40G non donné par la fiche." },
  { id: "nova-cx80pro", brand: "NovaStar", model: "CX80 Pro", family: 'NovaStar5G', eth: 16, maxPx: 35389440, fibre: { n: 2, conv: "Convertisseur fibre 40G NovaStar", ports: 16, per: 8, copy: true }, verify: true, src: "CX80 Pro Specifications V1.1.1 (16 × 5G de 2 592 000 px, 2 × 40G : OPT1 = ports 1–8, OPT2 = 9–16, 35,39 M px)", note: "Ports 5G (cartes de réception CA50E / CA50C / XA50). Nom du convertisseur 40G non donné par la fiche.", inputs: "HDMI 2.1; DP 1.4; 12G-SDI×4 | HDMI 2.0×4; 12G-SDI×4", maxW: 8192, maxH: 8192, inSrc: "CX80 Pro Specifications V1.1.1 (carte d'entrée 1 : HDMI 2.1, DP 1.4, 4 × 12G-SDI ; carte 2 : 4 × HDMI 2.0, 4 × 12G-SDI)" },
  { id: "nova-cx40pro", brand: "NovaStar", model: "CX40 Pro", family: 'NovaStar5G', eth: 6, maxPx: 9000000, src: "CX40 Pro Specifications V1.0.0 (6 × 5G de 2 592 000 px, 1 × 40G optique, 9 M px)", note: "Ports 5G (cartes de réception CA50E / CA50C / XA50). Sortie 40G : répartition des ports non précisée par la fiche." },
  { id: "nova-vx2000pro", brand: "NovaStar", model: "VX2000 Pro", family: 'NovaStar', eth: 20, maxPx: 13000000, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 20, per: 10, copy: true }, src: "VX2000 Pro Specifications V1.0.3 (20 × 1G, 13 M px ; OPT1 = ports 1–10, OPT2 = 11–20, OPT3/4 copie)" },
  { id: "nova-vx1000pro", brand: "NovaStar", model: "VX1000 Pro", family: 'NovaStar', eth: 10, maxPx: 6500000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 10, per: 10, copy: true }, src: "VX1000 Pro Specifications (10 × 1G, 6,5 M px ; OPT1 = ports 1–10, OPT2 copie)", inputs: "HDMI 2.0; HDMI 1.3×2; 3G-SDI", maxW: 10240, maxH: 8192, inSrc: "VX1000 Pro Specifications (HDMI 2.0, 2 × HDMI 1.3, 3G-SDI ; largeur max 10 240, hauteur max 8192)" },
  { id: "nova-vx600pro", brand: "NovaStar", model: "VX600 Pro", family: 'NovaStar', eth: 6, maxPx: 3900000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 6, per: 10, copy: true }, src: "VX600 Pro Specifications V1.3.0 (6 × 1G, 3,9 M px ; OPT1 = ports 1–6, OPT2 copie)", inputs: "HDMI 2.0; HDMI 1.3×2; 3G-SDI", maxW: 10240, maxH: 8192, inSrc: "VX600 Pro Specifications V1.3.0 (HDMI 2.0, 2 × HDMI 1.3, 3G-SDI ; largeur max 10 240, hauteur max 8192)" },
  { id: "nova-vx400pro", brand: "NovaStar", model: "VX400 Pro", family: 'NovaStar', eth: 4, maxPx: 2600000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 4, per: 10, copy: true }, src: "VX400 Pro Specifications V1.0.1 (4 × 1G, 2,6 M px ; OPT1 = ports 1–4, OPT2 copie)" },
  { id: "nova-vx16s", brand: "NovaStar", model: "VX16s", family: 'NovaStar', eth: 16, maxPx: 10400000, src: "VX16s Specifications V1.0.0 (16 × 1G, 10,4 M px)" },
  { id: "nova-vx1000", brand: "NovaStar", model: "VX1000", family: 'NovaStar', eth: 10, maxPx: 6500000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 10, per: 10, copy: true }, src: "VX1000 Specifications (10 × 1G, 2 × OPT, 6,5 M px)" },
  { id: "nova-vx600", brand: "NovaStar", model: "VX600", family: 'NovaStar', eth: 6, maxPx: 3900000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 6, per: 10, copy: true }, src: "VX600 Specifications V1.7.1 (6 × 1G, 2 × OPT, 3,9 M px)" },
  { id: "nova-vx400", brand: "NovaStar", model: "VX400", family: 'NovaStar', eth: 4, maxPx: 2600000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 4, per: 10, copy: true }, src: "VX400 spec sheet (4 × 1G, 2 × OPT, 2,6 M px)" },
  { id: "nova-vx6s", brand: "NovaStar", model: "VX6s", family: 'NovaStar', eth: 6, maxPx: 3900000, src: "VX6s Specifications (6 × 1G, 3,9 M px, pas de fibre)" },
  { id: "nova-vx4s", brand: "NovaStar", model: "VX4S / VX4S-N", family: 'NovaStar', eth: 4, maxPx: 2300000, src: "VX4S Specifications V1.1.3 (4 × 1G, 2,3 M px) ; catalogue NovaStar 2021 (VX4S-N : 4 × 1G, 2,3 M px)" },
  { id: "nova-vx4u", brand: "NovaStar", model: "VX4U", family: 'NovaStar', eth: 4, maxPx: 2300000, src: "VX4U cut sheet (4 × 1G, 2,3 M px)" },
  { id: "nova-vx2u", brand: "NovaStar", model: "VX2U", family: 'NovaStar', eth: 2, maxPx: 1300000, src: "VX2U Specifications V1.0.3 (2 × 1G, 1,3 M px)" },
  { id: "nova-ku20", brand: "NovaStar", model: "KU20", family: 'NovaStar', eth: 6, maxPx: 3900000, fibre: { n: 1, conv: "NovaStar CVT10 Pro", ports: 6, per: 10, copy: true }, src: "KU20 Specifications V1.1.0 (6 × 1G, 1 × 10G OPT, 3,9 M px)" },
  { id: "nova-novapro-uhdjr", brand: "NovaStar", model: "NovaPro UHD Jr", family: 'NovaStar', eth: 16, maxPx: 10400000, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 16, per: 8, copy: true }, src: "NovaPro UHD Jr Specifications (16 × 1G, 10,4 M px ; OPT1 = ports 1–8, OPT2 = 9–16, OPT3/4 secours)", note: "En entrée 8 ports, le CVT10 n'utilise que 8 de ses 10 sorties." },
  { id: "nova-novapro-uhd", brand: "NovaStar", model: "NovaPro UHD", family: 'NovaStar', eth: 16, maxPx: 8800000, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 16, per: 8, copy: true }, verify: true, src: "Catalogue NovaStar 2021 (16 × 1G ; OPT1 = ports 1–8, OPT2 = 9–16, OPT3/4 secours ; 8,8 M px dans le tableau, 10,4 M px dans le texte)", note: "Capacité contradictoire dans la source : 8,8 M px retenu." },
  { id: "nova-novapro-hd", brand: "NovaStar", model: "NovaPro HD", family: 'NovaStar', eth: 4, verify: true, src: "NovaPro HD Specifications (4 × 1G, 4 sorties OPT, max 3840 de large / 1920 de haut)", note: "Capacité totale non donnée par la fiche ; rôle des sorties fibre non précisé." },
  { id: "nova-mctrl4k", brand: "NovaStar", model: "MCTRL4K", family: 'NovaStar', eth: 16, maxPx: 8294400, fibre: { n: 2, conv: "NovaStar CVT4K", ports: 16, per: 16 }, src: "MCTRL4K Specifications (16 × 1G, OPT1 = ports 1–8, OPT2 = 9–16, OPT3/4 secours, 3840 × 2160 à 60 Hz) ; catalogue 2021 : CVT4K = 16 sorties Neutrik", note: "Cuivre et fibre pas en même temps.", inputs: "DP 1.2; HDMI 2.0; DVI-DL×2", maxW: 7680, maxH: 7680, inSrc: "MCTRL4K Specifications (DP 1.2, HDMI 2.0, 2 × DVI dual link ; largeur ou hauteur max 7680)" },
  { id: "nova-mctrlr5", brand: "NovaStar", model: "MCTRL R5", family: 'NovaStar', eth: 8, maxPx: 4147200, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 8, per: 10, copy: true }, src: "MCTRL R5 spec sheet (8 × 1G de 650 000 px, 3840 × 1080 à 60 Hz ; OPT1 = ports 1–8, OPT2 copie)" },
  { id: "nova-mctrl660pro", brand: "NovaStar", model: "MCTRL660 Pro", family: 'NovaStar', eth: 6, maxPx: 2304000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 6, per: 10, copy: true }, src: "MCTRL660 PRO User Manual V1.3.0 (6 × 1G de 650 000 px, 1920 × 1200 à 60 Hz ; OPT2 = secours d'OPT1)" },
  { id: "nova-mctrl700", brand: "NovaStar", model: "MCTRL700", family: 'NovaStar', eth: 6, maxPx: 2304000, src: "Catalogue NovaStar 2021 (6 × 1G de 650 000 px, 1920 × 1200 à 60 Hz)" },
  { id: "nova-mctrl660", brand: "NovaStar", model: "MCTRL660", family: 'NovaStar', eth: 4, maxPx: 2304000, src: "Catalogue NovaStar 2021 (4 × 1G de 650 000 px, 1920 × 1200 à 60 Hz)" },
  { id: "nova-mctrl600", brand: "NovaStar", model: "MCTRL600", family: 'NovaStar', eth: 4, maxPx: 2304000, src: "Catalogue NovaStar 2021 (4 × 1G de 650 000 px, 1920 × 1200 à 60 Hz)" },
  { id: "nova-mctrl300", brand: "NovaStar", model: "MCTRL300", family: 'NovaStar', eth: 2, maxPx: 1310720, src: "MCTRL300 Specifications (2 × 1G de 650 000 px ; 1280 × 1024)" },
  { id: "nova-msd300", brand: "NovaStar", model: "MSD300 (carte d'envoi)", family: 'NovaStar', eth: 2, maxPx: 1310720, src: "Catalogue NovaStar 2021 (2 × 1G ; 1280 × 1024, 2048 × 668…)" },
  { id: "nova-mbox600", brand: "NovaStar", model: "MBOX600", family: 'NovaStar', eth: 4, maxPx: 2300000, src: "Catalogue NovaStar 2021 (4 sorties LED, 2,3 M px)" },
  { id: "nova-h-20rj45", brand: "NovaStar", model: "H series · carte H_20xRJ45", family: 'NovaStar', eth: 20, maxPx: 13000000, src: "H20 Specifications V1.3.0 (carte d'envoi 20 × 1G, 13 M px)", note: "Châssis modulaire (H2, H5, H9, H15, H20) : un processeur par carte de sortie." },
  { id: "nova-h-16rj45", brand: "NovaStar", model: "H series · carte H_16xRJ45+2xfiber", family: 'NovaStar', eth: 16, maxPx: 10400000, fibre: { n: 2, conv: "NovaStar CVT10 Pro", ports: 16, per: 8, copy: true }, src: "H20 Specifications V1.3.0 (16 × 1G, 10,4 M px ; OPT1 copie ports 1–8, OPT2 copie 9–16)", note: "Châssis modulaire : un processeur par carte de sortie." },
  { id: "nova-h-4fiber", brand: "NovaStar", model: "H series · carte H_4xfiber", family: 'NovaStar', eth: 0, maxPx: 20800000, fibre: { n: 4, conv: "NovaStar CVT10 Pro", ports: 40, per: 10, only: true }, verify: true, src: "H20 Specifications V1.3.0 (4 × 10G OPT, 20,8 M px ; modes indépendant / copie / secours)", note: "40 ports en mode indépendant (4 × CVT10), à vérifier ; 20 en mode copie ou secours." },
  { id: "unilumin-sd600e", brand: "Unilumin", model: "SD600E (NovaStar MCTRL600)", family: 'NovaStar', eth: 4, maxPx: 2304000, verify: true, src: "Annonce used-stage-equipment : « Novastar MCTRL600 » réétiqueté, identique", note: "Boîtier NovaStar MCTRL600 vendu sous la marque Unilumin (identité non confirmée par Unilumin)." },
  { id: "unilumin-sd300e", brand: "Unilumin", model: "SD300E (NovaStar MCTRL300)", family: 'NovaStar', eth: 2, maxPx: 1310720, verify: true, src: "usedlighting.com (2 sorties Ethernet, 2048 × 668, calibration NovaStar) ; annonce eBay « MCTRL300 »", note: "Boîtier NovaStar MCTRL300 vendu sous la marque Unilumin (identité non confirmée par Unilumin)." },
  { id: "brom-sx40", brand: "Brompton", model: "Tessera SX40", family: 'Brompton', eth: 0, maxPx: 8847360, fibre: { n: 4, conv: "Brompton Tessera XD", ports: 40, per: 10, only: true }, src: "Tessera SX40 spec sheet (4 × 10G fibre + 4 × 10G cuivre vers Tessera XD, toile 4096 × 2160) · XD : 10 sorties 1G", inputs: "HDMI 2.0; 12G-SDI", maxW: 4096, maxH: 2160, inSrc: "Tessera SX40 Data Sheet (HDMI 2.0 600 MHz, 12G-SDI ; 4096 × 2160 max, progressif)" },
  { id: "brom-s8", brand: "Brompton", model: "Tessera S8", family: 'Brompton', eth: 8, maxPx: 4200000, verify: true, src: "Tessera S8 (8 × 1G, 525 k px / port à 60 Hz 8 bit ; capacité totale calculée : 8 × 525 k)", inputs: "HDMI 2.0; 12G-SDI", maxW: 4096, maxH: 2160, inSrc: "Tessera S8 (HDMI 2.0, 12G-SDI ; 4096 × 2160 max, progressif)" },
  { id: "cl-x20", brand: "Colorlight", model: "X20", family: 'Colorlight', eth: 20, maxPx: 13000000, fibre: { n: 2, conv: "Convertisseur fibre Colorlight", ports: 20, per: 10 }, verify: true, src: "X20 (20 × 1G, 2 × 10G fibre en option, pas en même temps que le cuivre, 13 M px)" },
  { id: "cl-x16e", brand: "Colorlight", model: "X16E", family: 'Colorlight', eth: 16, maxPx: 10480000, src: "X16E (16 × 1G, 10,48 M px)" },
  { id: "cl-x8", brand: "Colorlight", model: "X8", family: 'Colorlight', eth: 8, maxPx: 5000000, src: "X8 Specification (8 × 1G, 5 M px)" },
  { id: "cl-z6pro", brand: "Colorlight", model: "Z6 Pro", family: 'Colorlight', eth: 0, maxPx: 8847360, fibre: { n: 4, conv: "Colorlight H10FN", ports: 40, per: 10, only: true }, verify: true, src: "Z6 Pro Specification V1.2 (4 × 10G fibre, avec H10FN, 8,85 M px)" },
];
/** « NovaStar MX40 Pro » or the family label of processor settings. */
export function procModelLabel(pr) { const r = procRef(pr && pr.ref); return r ? `${r.brand} ${r.model}` : (PROCESSORS[pr && pr.type] ? PROCESSORS[pr.type].label : (pr && pr.type) || '—'); }
// verify lives at the top level (the database has one « À vérifier » column for the whole row)
const normRef = (r) => { const o = { ...r, fibre: r.fibre ? { ...r.fibre } : undefined }; if (o.fibre && o.fibre.verify) { o.verify = true; delete o.fibre.verify; } if (!o.fibre) delete o.fibre; return o; };
/** Built-in references (fallback when the shared database has no « Processeurs » tab). */
export const PROC_REFS_BUILTIN = PROC_REFS.map(normRef);
PROC_REFS.splice(0, PROC_REFS.length, ...PROC_REFS_BUILTIN.map(normRef));
// every reference seen this session (built-in, each database loaded) and the copies saved in the open project: a project
// keeps its processors when the shared database renames or drops a reference
const SEEN_REFS = new Map(PROC_REFS_BUILTIN.map((r) => [r.id, r])), PROJ_REFS = new Map();
/** v1.50.191: the processor references come from the shared database like the LED cabinets and projectors.
 *  list = validated rows of the « Processeurs » tab, or null to go back to the built-in references. Kept in place
 *  (PROC_REFS is the same array) so every reader sees the change. */
export function setProcLibrary(list) {
  const src = Array.isArray(list) && list.length ? list : PROC_REFS_BUILTIN;
  // v1.50.199: inputs / max width / height not (yet) in the database row -> the built-in values of the same id
  const bi = new Map(PROC_REFS_BUILTIN.map((r) => [r.id, r]));
  const fill = (r) => { const b = bi.get(r.id); if (!b) return r; const o = { ...r }; for (const k of ['inputs', 'maxW', 'maxH', 'inSrc']) if ((o[k] == null || o[k] === '') && b[k] != null) o[k] = b[k];
    // v1.50.251: a row still giving the 40 ports mode as the fibre mode (MX40 Pro before 1.50.251) -> the 20 ports mode
    // with its copy outputs; the 40 ports mode stays as a choice
    if (b.fibre && b.fibre.ports40 && o.fibre) o.fibre = o.fibre.ports === b.fibre.ports40 && !o.fibre.copy ? { ...b.fibre } : { ...o.fibre, ports40: b.fibre.ports40 };
    return o; };
  PROC_REFS.splice(0, PROC_REFS.length, ...src.map(fill).map(normRef));
  for (const r of PROC_REFS) SEEN_REFS.set(r.id, r);
}
export const procRef = (id) => (id ? PROC_REFS.find((r) => r.id === id || (r.aliases && r.aliases.includes(id))) || SEEN_REFS.get(id) || PROJ_REFS.get(id) || null : null);
/** Ids of the references a project uses (default model + each processor). */
const usedRefIds = (proc) => [...new Set([proc && proc.ref, ...((proc && Array.isArray(proc.units) ? proc.units : []).map((u) => u && u.ref))].filter(Boolean))];
/** Copy the references a project uses into it (processor.refLib), so the file carries them. Call inside an edit. */
export function stampProcRefs(proc) {
  if (!proc) return;
  const ids = usedRefIds(proc);
  if (!ids.length) { delete proc.refLib; return; }
  const lib = {};
  for (const id of ids) { const r = procRef(id); if (r) lib[id] = normRef(r); }
  proc.refLib = lib;
}
/** Make the references saved in a project (processor.refLib) known, behind the current library. */
export function useProjectProcRefs(proc) {
  const lib = proc && proc.refLib;
  if (!lib || typeof lib !== 'object') return;
  for (const [id, r] of Object.entries(lib)) if (r && r.brand && r.model) PROJ_REFS.set(id, normRef({ ...r, id }));
}
/** Ports a reference gives, with or without its fibre converters. */
export const refPorts = (r, fibre) => (r ? (fibre && r.fibre ? (fibre === 40 && r.fibre.ports40 ? r.fibre.ports40 : r.fibre.ports) : (r.eth || (r.fibre ? r.fibre.ports : 16))) : 16);
/** v1.50.251: fibre mode of a processor setting ({ model: 'ref' } = the data-sheet mode, 'ref40' = 40 ports mode of an
 *  MX40 Pro): the value refPorts takes (false, true or 40). */
export const refFibreMode = (cvt) => (cvt && cvt.model === 'ref40' ? 40 : !!(cvt && cvt.model === 'ref'));
export const PORT_COLORS = ['#00E5FF', '#FFD400', '#FF3DF2', '#7CFF4F', '#FF8A00', '#4D7CFF', '#FF2E4D', '#B6FF00', '#00FFA8', '#C77DFF', '#FFFFFF', '#FF6FB5'];

export const OUTPUT_PRESETS = [
  [1920, 1080], [2560, 1440], [3840, 2160], [4096, 2160], [7680, 1080], [3840, 1080], [1920, 1200], [2048, 1080]
];

// ------------------------------------------------------------------ ids / misc
export function uid(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
}
export const clone = (o) => JSON.parse(JSON.stringify(o));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const toInt = (v, d = 0) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : d; };
export const toNum = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };

// ------------------------------------------------------------------ colour helpers
export function hexToRgb(hex) {
  let h = String(hex || '#000').replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex(r, g, b) {
  const c = (v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return ('#' + c(r) + c(g) + c(b)).toUpperCase();
}
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4;
    }
    h *= 60;
  }
  return [h, s, l];
}
export function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
export function hueShift(hex, deg) {
  if (!deg) return hex;
  const [h, s, l] = rgbToHsl(...hexToRgb(hex));
  return rgbToHex(...hslToRgb(h + deg, s, l));
}
export function shade(hex, f) { // f<1 darker, f>1 lighter (towards white)
  const [r, g, b] = hexToRgb(hex);
  if (f <= 1) return rgbToHex(r * f, g * f, b * f);
  const k = f - 1;
  return rgbToHex(r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k);
}
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** Resolved palette (array of 2..4 hex colours) for a screen. */
export function surfacePalette(screen) {
  const c = screen.colors || {};
  let base;
  if (c.preset && c.preset !== 'Custom' && COLOR_PRESETS[c.preset]) {
    const p = COLOR_PRESETS[c.preset];
    // a 4th colour for quad mode: complementary-ish mid shade
    base = [p[0], p[2], p[1], shade(p[1], 1.45)];
  } else {
    base = [c.c1 || '#FF00CE', c.c2 || '#FFCC00', c.c3 || '#8300FF', c.c4 || '#00FFCC'];
  }
  const n = clamp(toInt(c.count, 2), 1, 4);
  return base.slice(0, n).map((h) => hueShift(h, toNum(c.hue, 0)));
}

// ------------------------------------------------------------------ factories
export function defaultStyle() {
  return {
    // tile grid
    grid: true, gridOpacity: 0.55, gridColor: '#FFFFFF', gridDashed: false, gridWidth: 1,
    tileX: true, tileXOpacity: 0.18,                 // faint X in each tile
    tileMarks: 'none', tileMarkOpacity: 0.6,         // per-cabinet marks: none | cross (corner crosspoints) | plus (centre) | circle | ring (circle + plus)
    outerCircles: false,                             // concentric circles from the screen centre, one per cabinet height
    numbering: 'none',                               // none | colrow | rowcol | letters | index | snake-h | snake-v
    numberingScale: 1, numberingOpacity: 0.75,
    // screen guides
    diagonals: true, circle: true, circleSize: 0.9, cornerCircles: false,
    axis: true, border: true, borderColor: '#FFFFFF', borderWidth: 2,
    cornerMarkers: true, cornerMarkerColor: '#4DFFE1',
    guideColor: '#FFFFFF', guideOpacity: 0.85, guideDash: 8, guideWidth: 1.5,
    // centre label
    labelShape: 'pill',                              // pill | hexagon | circle | rect | none
    showName: true, showSize: true, sizeFormat: 'wxh', // wxh ("W 2816 X H 2304") | x ("2816 × 2304")
    showPhysical: true,                              // metres if pitch set
    fontFamily: 'Arial',
    labelScale: 1, labelMax: 96, labelPerSlice: true, textColor: '#FFFFFF', textStroke: true, strokeColor: '#000000', strokeWidth: 0.08,
    shapeFill: '#000000', shapeOpacity: 0.35, shapeBorder: '#FFFFFF', shapeBorderWidth: 1.5,
    pillColor: '#D9D9D9', pillTextColor: '#222222',
    // logos placed on every surface / slice (per-surface override = another list)
    logoSlots: [newLogoSlot({ id: 'lgs_default' })],
    // free text zones (per-surface override = another list)
    textSlots: [],
    // info overlay (top-left of each slice, output space)
    info: true, infoScale: 1, infoColor: '#FFFFFF', infoBg: false,
    // output footer
    footer: true, footerTemplate: '{project} - {output} - {w}x{h}', footerScale: 1, footerColor: '#FFFFFF', blendView: 'zones',
    // footer block = logo (left of the text) + text, in a corner of each output; '@app' = Pixel2Pixel logo (forced in Free)
    footerCorner: 'br', footerLogo: true, footerLogoId: '@app',
    // LED cabling overlay
    cabling: false, cablingWidth: 1, cablingLabels: true, cablingDim: 0.35, cablingUsage: true,   // cablingUsage: load % of each port on its line
    powerPath: false,
    // animation
    anim: { enabled: false, type: 'scan', dir: 'lr', width: 0.25, speed: 1, color: '#FFFFFF', counter: true, space: 'screen' }   // space: 'screen' | 'comp' | 'stage' (render.js › drawAnim)
  };
}

export function newSurface(props = {}) {
  const s = {
    id: uid('scr'),
    name: 'SURFACE',
    group: '',
    kind: 'led',                                     // 'led' | 'proj' (projection screen: physical size in metres, lit by projectors in 3D)
    phys: { w: 0, h: 0 },                            // proj: physical size (m)
    gain: 1,                                         // proj: screen gain (luminance = lux × gain / π)
    wholeTiles: true,                                // size always a whole number of cabinets
    w: 1920, h: 1080,
    visible: true,
    tile: { mode: 'px', tw: 128, th: 128, cols: 15, rows: 8 },
    pitch: 0,                                        // mm, 0 = unknown
    panel: null,                                     // snapshot of the library cabinet { id, brand, model, pitch, cabW, cabH, pxW, pxH, kg, wMax, wAvg }
    pattern: 'checker',
    colors: { preset: 'Red', count: 2, hue: 0, c1: '#FF00CE', c2: '#FFCC00', c3: '#8300FF', c4: '#00FFCC', gradA: '#FF1A1A', gradB: '#1E1EFF', gradDir: 'v', tone: 0.22, smooth: true },   // tone = darkening of every other cabinet (premium patterns)
    virtual: [],                                      // "c,r" keys of virtual (blank) tiles
    shapes: {},                                       // v1.50.234: "c,r" → custom cabinet shape id (half, quarter, triangle, radius)
    data: { flow: 'rows', pattern: 'serpentine', start: 'tl', balance: true, wholeLines: true, portPx: 0, perPort: 0, portStart: 1 },  // LED data chain (portPx 0 = processor default): serpentine, whole rows, from the top left
    power: { flow: 'auto', pattern: 'serpentine', start: 'tl', balance: true, wholeLines: true, perCircuit: 0, wattsMax: 0, wattsAvg: 0, kg: 0, circuitStart: 1 }, // perCircuit 0 = auto from W; flow 'auto' = balanced columns (rows when a column is under half a circuit)
    comp: { x: 0, y: 0, rot: 0, flip: false },    // Input Selection in the composition (Resolume)
    // Stage 3D (metres, Y up). x/y/z = centre of the screen; rotations in degrees (Y = yaw, X = tilt, Z = roll)
    // curve: 'none' | 'h' (columns facet around a vertical axis) | 'v' (rows facet around a horizontal axis); curveDeg = angle between adjacent cabinets, + = concave (towards the audience)
    stage: { placed: false, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, curve: 'none', curveDeg: 0, jh: [], jv: [], rail: '', railOffset: 0, railFlip: false, upside: false, src: 'auto' },   // upside: screen hung upside down on its rail (180° about its normal)
      // src: 'auto' (composition video if set) | 'map' | 'dev:<deviceId>'   // curve 'joints': jh / jv = angle at each column / row joint (deg)
    style: {}                                         // per-surface overrides of project.style (multi-selection editing)
  };
  const out = deepAssign(s, props);
  if (out.kind === 'proj' && !(props && props.pattern)) { out.pattern = 'projgrid'; out.pmig = 1; }
  return out;
}

export function newOutput(props = {}) {
  const o = {
    id: uid('out'),
    name: 'OUTPUT1',
    w: 3840, h: 2160,
    bg: '#000000',
    logo: { show: false, x: 3000, y: 60, w: 700, id: '' },   // id '' = first logo of the library
    footer: null   // logo + text block of this output: null = project setting (style.footerCorner / footerLogo / footerLogoId), else { corner, logo, logoId }
  };
  return deepAssign(o, props);
}

export function newSlice(screen, outputId, props = {}) {
  return deepAssign({
    id: uid('slc'),
    surfaceId: screen.id,
    name: '',           // Resolume slice name; '' = surface name
    out: outputId,
    src: { x: 0, y: 0, w: screen.w, h: screen.h },
    x: 0, y: 0,
    rot: 0,             // degrees, clockwise, free (0 / 90 / 180 / 270 keep crop handles)
    flip: false,
    ow: 0, oh: 0,       // size of the content on the output (0 = 1:1 with src). ≠ src = scaled slice (warned)
    blend: { l: 0, r: 0, t: 0, b: 0 }   // soft edge widths (px of the slice content) — projector overlaps
  }, props);
}

export function newRender(props = {}) {
  return deepAssign({
    preset: 'studio', tech: false, labels: false, sky: 'solid', skyTop: '#1b2133', skyBottom: '#0a0d16',
    haze: 0, hazeColor: '#20242e',
    ambient: 1, sun: 1, sunColor: '#ffffff',
    bloom: true, bloomStrength: 0.35, bloomRadius: 0.4, bloomThreshold: 0.55,
    reflect: false, reflectAmount: 0.35,
    spill: true, spillIntensity: 1,
    quality: 'normal', fov: 50
  }, props);
}
/** Stage deck: auto = footprint from the screens (back edge at the upstage-most screen, towards the audience +Z). */
export function newDeck(props = {}) {
  return deepAssign({ on: false, auto: true, w: 12, d: 8, h: 1, x: 0, z: 4, color: '' }, props);
}
export const deckOf = (st) => newDeck((st && st.deck) || {});
/** v1.60.1 — « écran composé »: the sections of a screen with several cabinet models (same s.mix) counted as ONE screen
 *  when s.mixOne (chosen when cutting it, switched later in the inspector); otherwise each section is a screen. */
export const screenKey = (s) => (s && s.mix && s.mixOne ? 'mix:' + s.mix : s ? s.id : '');
/** Name of the screen a surface belongs to: the composite screen's name (its group, else the joint's / its own name
 *  without the section letter, else its group), or the surface's name. */
export function screenName(s) {
  if (!(s && s.mix && s.mixOne)) return s ? s.name : '';
  return String(s.name || '').replace(/\s+[A-Z]$/, '').trim() || (s.group || '').trim() || s.name;   // « ÉCRAN 2 A » → « ÉCRAN 2 »
}
/** Screens as people count them: [{ key, name, surfaces: [...] }] in the order of the list given (default: LED screens). */
export function logicalScreens(p, list = null) {
  const src = list || (p.surfaces || []).filter((s) => s.kind !== 'proj'), out = [], at = new Map();
  for (const s of src) { const k = screenKey(s); if (!at.has(k)) { at.set(k, out.length); out.push({ key: k, name: screenName(s), surfaces: [] }); } out[at.get(k)].surfaces.push(s); }
  return out;
}
/** v1.60.1: height of the venue floor (m). A deck set below the 0 (stage on the 0, audience lower: CAPEO, stairs down
 *  into the crowd) puts the floor at the deck's base; otherwise 0. stage.floorY, when set, wins. */
export function floorLevel(st) {
  if (st && st.floorY != null && isFinite(+st.floorY)) return +st.floorY;
  const D = deckOf(st);
  return D.on && +D.y < 0 ? +D.y : 0;
}
/** v1.60.1: where the crowd stands: its own height (crowd.y) or the venue floor. */
export const crowdLevel = (st) => (st && st.crowd && st.crowd.y != null && isFinite(+st.crowd.y) ? +st.crowd.y : floorLevel(st));
export function newCrowd(props = {}) {
  return deepAssign({ enabled: false, anchor: 'front', width: 30, depth: 18, dist: 3, x: 0, z: 0, avoid: true, density: 1.2, height: 1.75, arms: 15, bounce: false, color: '#1d2028', seed: 7 }, props);
}
/** Environment presets for the 3D view (values merged into stage.render; crowd toggled where it makes sense). */
export const RENDER_PRESETS = {
  studio:  { sky: 'solid', haze: 0, ambient: 1, sun: 1, sunColor: '#ffffff', bloom: true, bloomStrength: 0.35, bloomRadius: 0.4, bloomThreshold: 0.55, reflect: false, spill: true, spillIntensity: 0.6, _bg: '#14171e', _floor: '#22262f' },
  concert: { sky: 'solid', haze: 0.22, hazeColor: '#0b0d12', ambient: 0.12, sun: 0.04, sunColor: '#8fa6ff', bloom: true, bloomStrength: 0.7, bloomRadius: 0.45, bloomThreshold: 0.45, reflect: true, reflectAmount: 0.3, spill: true, spillIntensity: 1.6, _bg: '#040507', _floor: '#0d0e11' },
  festival:{ sky: 'gradient', skyTop: '#02040c', skyBottom: '#141a33', haze: 0.18, hazeColor: '#0c1020', ambient: 0.25, sun: 0.12, sunColor: '#9fb4ff', bloom: true, bloomStrength: 0.65, bloomRadius: 0.45, bloomThreshold: 0.45, reflect: false, spill: true, spillIntensity: 1.3, _floor: '#121318' },
  sunset:  { sky: 'gradient', skyTop: '#241a3d', skyBottom: '#f0884a', haze: 0.12, hazeColor: '#7a4d52', ambient: 0.65, sun: 0.9, sunColor: '#ffb27a', bloom: true, bloomStrength: 0.45, bloomRadius: 0.4, bloomThreshold: 0.5, reflect: false, spill: true, spillIntensity: 0.8, _floor: '#3a3230' },
  day:     { sky: 'gradient', skyTop: '#5f9ee3', skyBottom: '#dfe9f3', haze: 0.06, hazeColor: '#c9d7e6', ambient: 1.3, sun: 1.8, sunColor: '#fff6e8', bloom: true, bloomStrength: 0.15, bloomRadius: 0.3, bloomThreshold: 0.8, reflect: false, spill: true, spillIntensity: 0.25, _floor: '#6b6f73' },
  venue:   { sky: 'solid', haze: 0.22, hazeColor: '#0a0a0c', ambient: 0.1, sun: 0, sunColor: '#ffffff', bloom: true, bloomStrength: 0.6, bloomRadius: 0.45, bloomThreshold: 0.45, reflect: true, reflectAmount: 0.4, spill: true, spillIntensity: 1.5, _bg: '#09090b', _floor: '#141416' },
  // technical 3D (Disguise-like): neutral grey world, flat light, LEDs unlit, outlines + name tags, perspective
  atelier: { tech: true, labels: true, techLine: '#202226', techGridA: '#6c6e72', techGridB: '#85878b', techHuman: '#34363b', deckColor: '#696b70', sky: 'solid', haze: 0.08, hazeColor: '#7b7d81', ambient: 1.45, sun: 0.45, sunColor: '#ffffff', bloom: false, reflect: false, spill: false, _bg: '#7b7d81', _floor: '#5d5f63' },
  atelierDark: { tech: true, labels: true, labelBg: 'rgba(222,226,232,0.92)', labelInk: '#15171b', techLine: '#c9ced6', techGridA: '#34373c', techGridB: '#45494f', techHuman: '#6a6e76', deckColor: '#33363b', sky: 'solid', haze: 0.08, hazeColor: '#2a2c30', ambient: 1.3, sun: 0.45, sunColor: '#ffffff', bloom: false, reflect: false, spill: false, _bg: '#2a2c30', _floor: '#212326' },
  plan:    { planView: true, labels: true, tech: true, techLine: '#1b1e24', techGridA: '#c9cdd5', techGridB: '#9ba2ae', sky: 'solid', haze: 0, ambient: 1.5, sun: 0.55, sunColor: '#ffffff', bloom: false, reflect: false, spill: false, _bg: '#f3f4f6', _floor: '#e8eaee' },
  planDark:{ planView: true, labels: true, tech: true, techLine: '#d9dee7', techGridA: '#2c323c', techGridB: '#46505f', sky: 'solid', haze: 0, ambient: 1.15, sun: 0.6, sunColor: '#ffffff', bloom: false, reflect: false, spill: false, _bg: '#0f1216', _floor: '#161a20' }
};

export function newStage() {
  return {
    pitchDefault: 3.9,          // mm, used when a surface has neither pitch nor cabinet model
    floor: true, grid: true, human: true, backs: true, axes: false,
    deck: newDeck(),            // stage deck (praticable) drawn under / in front of the screens
    bg: '#14171e', floorColor: '#22262f',
    glow: 1,                    // LED brightness multiplier in the 3D view
    views: [],                  // saved cameras { id, name, pos:[x,y,z], target:[x,y,z], fov }
    render: newRender(),        // look of the 3D view (environment, bloom, reflections, LED spill…)
    crowd: newCrowd(),          // instanced audience
    video: { comp: '', compLabel: '', overlay: false },   // live input feeding the composition in 3D (capture card / NDI virtual camera)
    camTransition: 450,         // ms, camera moves between views (0 = cut)
    people: [],                 // performers / crew to check projector beams: { id, name, x, y, z, ry, h, arms, color }
    cues: [],                   // motion cues (motorised surfaces / models): { id, name, fade, wait, pos: { 's:<id>' | 'm:<id>': { axis: value } } }
    motionLoop: false,
    rails: [],                  // plan paths screens follow: { id, name, x, z, ry, closed, segs: [{ t:'line', len } | { t:'arc', r, a }] }
    models: []                  // { id, name, kind:'glb'|'gltf'|'obj', data: dataURL, x,y,z, rx,ry,rz, scale, unit, opacity, visible, color }
  };
}

// ------------------------------------------------------------------ rails (complex curves)
// A rail is a path on the floor plane (X/Z, metres) made of straight lines and arcs, like a cabinet-lock layout.
// Screens attached to a rail follow it from `railOffset` (m along the path) over their physical width; their height is stage.y.
// Arc angle a (deg): + turns towards +Z (the front side: concave for the audience), − turns away (convex). Path bbox is centred on (x, z).
/** Cabinet cut positions (px) used by the 3D facets and the joint angles. No cabinets known: virtual 0.5 m cabinets. */
export function jointCuts(p, s) {
  const ti = tileInfo(s);
  const m = surfaceMeters(p, s);
  let tw = ti.tw, th = ti.th;
  if (s.tile.mode === 'none') { tw = Math.max(1, Math.round(0.5 / m.mx)); th = Math.max(1, Math.round(0.5 / m.my)); }
  const cut = (len, step) => { const c = [0]; for (let v = step; v < len - 1e-6; v += step) c.push(v); c.push(len); return c; };
  return { xc: cut(s.w, tw), yc: cut(s.h, th), virtual: s.tile.mode === 'none' };
}

export function newRail(props = {}) {
  return deepAssign({ id: uid('rail'), name: 'RAIL', x: 0, z: 0, ry: 0, h0: 0, closed: false, segs: [{ t: 'arc', r: 8, a: 40 }] }, props);
}

export function railBuild(rail) {
  // turtle walk: pieces with start point / heading
  const pieces = [];
  let x = 0, z = 0, th = (+rail.h0 || 0) * Math.PI / 180, len = 0;
  for (const sg of rail.segs || []) {
    if (sg.t === 'line') {
      const L = Math.max(0, +sg.len || 0);
      pieces.push({ t: 'line', d0: len, L, x, z, th });
      x += L * Math.cos(th); z += L * Math.sin(th); len += L;
    } else {
      const r = Math.max(0.05, +sg.r || 1), a = (+sg.a || 0) * Math.PI / 180;
      const L = Math.abs(a) * r;
      const sgn = a >= 0 ? 1 : -1;
      const cx = x - sgn * r * Math.sin(th), cz = z + sgn * r * Math.cos(th);
      pieces.push({ t: 'arc', d0: len, L, cx, cz, r, th, sgn });
      th += a;
      x = cx + sgn * r * Math.sin(th); z = cz - sgn * r * Math.cos(th);
      len += L;
    }
  }
  const raw = (d) => {
    if (!pieces.length) return { x: d, z: 0, th: (+rail.h0 || 0) * Math.PI / 180 };
    if (rail.closed && len > 0) d = ((d % len) + len) % len;
    let pc = pieces[pieces.length - 1];
    for (const q of pieces) if (d <= q.d0 + q.L) { pc = q; break; }
    if (d < 0) pc = pieces[0];
    const u = d - pc.d0;
    if (pc.t === 'line') return { x: pc.x + u * Math.cos(pc.th), z: pc.z + u * Math.sin(pc.th), th: pc.th };
    const ph = pc.th + pc.sgn * u / pc.r;
    return { x: pc.cx + pc.sgn * pc.r * Math.sin(ph), z: pc.cz - pc.sgn * pc.r * Math.cos(ph), th: ph };
  };
  // origin of the rail: by default the centre of the path's bounding box; with an anchor (open rails) the start, the
  // middle or the end of the path stays at the rail origin with its heading = h0, whatever the shape: bending the rail
  // keeps that point in place and moves the rest (« on part de la gauche / du centre / de la droite »)
  const anchor = !rail.closed && len > 0 && (rail.anchor === 'start' || rail.anchor === 'center' || rail.anchor === 'end') ? rail.anchor : null;
  let at;
  if (anchor) {
    const dA = Number.isFinite(+rail.anchorD) && rail.anchorD !== '' && rail.anchorD !== null ? clamp(+rail.anchorD, 0, len) : anchor === 'start' ? 0 : anchor === 'end' ? len : len / 2;
    const qA = raw(dA), th0 = (+rail.h0 || 0) * Math.PI / 180, rot = th0 - qA.th;
    const c = Math.cos(rot), s = Math.sin(rot);
    at = (d) => { const q = raw(d), dx = q.x - qA.x, dz = q.z - qA.z; return { x: dx * c - dz * s, z: dx * s + dz * c, th: q.th + rot }; };
  } else {
    let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
    const nb = Math.max(2, Math.ceil(len / 0.05));
    for (let i = 0; i <= nb; i++) { const q = raw(len * i / nb); bx0 = Math.min(bx0, q.x); bx1 = Math.max(bx1, q.x); bz0 = Math.min(bz0, q.z); bz1 = Math.max(bz1, q.z); }
    const ox = len ? (bx0 + bx1) / 2 : 0, oz = len ? (bz0 + bz1) / 2 : 0;
    at = (d) => { const q = raw(d); return { x: q.x - ox, z: q.z - oz, th: q.th }; };
  }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const n = Math.max(2, Math.ceil(len / 0.05));
  for (let i = 0; i <= n; i++) { const q = at(len * i / n); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); }
  // distances where the path bends: joints + arc subdivisions (≤ 3°)
  const bends = (d0, d1) => {
    const out = [];
    for (const q of pieces) {
      if (q.t !== 'arc') { out.push(q.d0, q.d0 + q.L); continue; }
      const k = Math.max(1, Math.ceil(Math.abs(q.L / q.r) / (3 * Math.PI / 180)));
      for (let i = 0; i <= k; i++) out.push(q.d0 + q.L * i / k);
    }
    if (rail.closed && len > 0) { const base = [...out]; for (const m of [-1, 1, 2]) for (const v of base) out.push(v + m * len); }
    return out.filter((v) => v > d0 + 1e-6 && v < d1 - 1e-6);
  };
  return { len, at, bends, pieces, size: { w: x1 - x0, d: z1 - z0 }, anchor };
}

/** Rail-local point -> plan (world X / Z), as stage3d places a rail: Y rotation ry (degrees) then translation. */
export function railToWorld(rail, q) {
  const a = (+rail.ry || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: (+rail.x || 0) + q.x * c + q.z * s, z: (+rail.z || 0) - q.x * s + q.z * c, th: q.th - a };
}
/** Changes the anchor of a rail without moving it: the new anchor point keeps its place and heading. */
export function setRailAnchor(rail, anchor, dAnchor = null) {
  const before = railBuild(rail);
  const dA = Number.isFinite(dAnchor) ? clamp(dAnchor, 0, before.len) : anchor === 'start' ? 0 : anchor === 'end' ? before.len : before.len / 2;
  const w = railToWorld(rail, before.at(dA));
  const lq = before.at(dA);
  rail.anchor = anchor || '';
  rail.anchorD = anchor && Number.isFinite(dAnchor) ? Math.round(dA * 10000) / 10000 : null;
  if (!anchor) {   // back to the bounding-box centre: keep the rail where it is (same start heading, same middle point)
    rail.h0 = Math.round(before.at(0).th * 180 / Math.PI * 10000) / 10000;
    const auto = railBuild(rail);
    const ref = before.at(before.len / 2), now = auto.at(auto.len / 2);
    const a = (+rail.ry || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const dx = ref.x - now.x, dz = ref.z - now.z;
    rail.x = Math.round(((+rail.x || 0) + dx * c + dz * s) * 10000) / 10000; rail.z = Math.round(((+rail.z || 0) - dx * s + dz * c) * 10000) / 10000;
    return;
  }
  rail.h0 = Math.round(lq.th * 180 / Math.PI * 10000) / 10000;   // heading at the anchor, rail-local
  rail.x = Math.round(w.x * 10000) / 10000; rail.z = Math.round(w.z * 10000) / 10000;
}
/** Bends a rail: the first arc gets angle a (degrees), every arc is scaled the same way and keeps its length
 *  (radius adjusted), so the screens keep their size along the rail. |a| ≥ 0.5° (nearly straight). */
export function setRailBend(rail, a) {
  let arcs = (rail.segs || []).filter((sg) => sg.t === 'arc');
  if (!arcs.length) {   // straight rail: its lines become arcs of the same length
    for (const sg of rail.segs || []) if (sg.t === 'line') { const L = Math.max(0.01, +sg.len || 0); sg.t = 'arc'; sg.a = 1; sg.r = L / (Math.PI / 180); delete sg.len; }
    arcs = (rail.segs || []).filter((sg) => sg.t === 'arc');
    if (!arcs.length) return;
  }
  const a0 = +arcs[0].a || 1;
  let target = +a || 0;
  if (Math.abs(target) < 0.5) target = target < 0 ? -0.5 : 0.5;
  const k = target / a0;
  for (const sg of arcs) {
    const L = Math.abs(+sg.a || 0) * Math.PI / 180 * Math.max(0.05, +sg.r || 1);
    let na = (+sg.a || 0) * k;
    if (Math.abs(na) < 0.5) na = na < 0 ? -0.5 : 0.5;
    sg.a = Math.round(na * 1000) / 1000;
    sg.r = Math.round(Math.max(0.05, L / (Math.abs(sg.a) * Math.PI / 180)) * 10000) / 10000;
  }
}

/** Preset rail sized to a total length L (m). kind: arc | circle | half | s | wave | wrap | line */
export function railPreset(kind, L, o = {}) {
  const r2 = (v) => Math.round(v * 1000) / 1000;
  const A = o.angle ?? 60;
  switch (kind) {
    case 'circle': return { closed: true, segs: [{ t: 'arc', r: r2(L / (2 * Math.PI)), a: o.inward ? 360 : -360 }] };
    case 'half': return { closed: false, segs: [{ t: 'arc', r: r2(L / Math.PI), a: o.inward ? 180 : -180 }] };
    case 's': { const r = r2(L / 2 / (A * Math.PI / 180)); return { closed: false, h0: -A / 2, segs: [{ t: 'arc', r, a: A }, { t: 'arc', r, a: -A }] }; }
    case 'wave': { const n = Math.max(2, o.waves || 4); const r = r2(L / n / (A * Math.PI / 180)); return { closed: false, h0: -A / 2, segs: Array.from({ length: n }, (_, i) => ({ t: 'arc', r, a: i % 2 ? -A : A })) }; }
    case 'wrap': { const r = o.radius || 1; const arc = Math.PI / 2 * r; return { closed: false, h0: 90, segs: [{ t: 'arc', r, a: -90 }, { t: 'line', len: r2(Math.max(0.1, L - 2 * arc)) }, { t: 'arc', r, a: -90 }] }; }
    case 'line': return { closed: false, h0: 0, segs: [{ t: 'line', len: r2(L) }] };
    default: return { closed: false, h0: -A / 2, segs: [{ t: 'arc', r: r2(L / (A * Math.PI / 180)), a: A }] };
  }
}

export function newModel3d(props = {}) {
  return deepAssign({ id: uid('m3d'), name: 'MODÈLE', kind: 'glb', data: null, x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, scale: 1, unit: 'm', opacity: 1, visible: true, color: '', hidden: [] }, props);   // hidden: element ids (modelwizard.js)
}

/**
 * Video projector. Placed in metres like screens; looks along its local −Z (Euler YXZ, degrees), so a projector with the
 * same rotation as a screen faces it. tr = throw ratio (distance / image width); shiftH / shiftV = lens shift in % of the
 * image width / height (+ = right / up). Its image comes from output `out` (one Resolume screen per projector).
 */
export function newProjector(props = {}) {
  return deepAssign({
    id: uid('prj'), name: 'PROJ 1', lib: '', brand: '', model: '', resW: 1920, resH: 1200, lumens: 20000, stack: 1,
    lens: '', trMin: 1.2, trMax: 2.4, tr: 1.6, shiftH: 0, shiftV: 0, shiftRangeH: [-30, 30], shiftRangeV: [-50, 50],
    shiftConv: 'full',          // how the maker states lens shift: 'full' (% of the image) | 'half' (% of half the image, Barco)
    ceiling: false, rear: false, portrait: false, // installation: ceiling = rolled 180°, rear = behind the screen, portrait = body on its side (rolled 90°)
    x: 0, y: 2, z: 10, rx: 0, ry: 0, rz: 0, out: '', visible: true, color: '#4F8BFF', kg: 0, watts: 0
  }, props);
}

/** A person standing on stage (feet at y), facing −Z when ry = 0 … i.e. towards the audience for ry = 180. */
/** The 1.80 m scale silhouette is a person of the scene (ref: true), shown when stage.human is on: selectable, movable. v1.50.230 */
export function ensureRefPerson(p) {
  const st = p.stage; st.people = st.people || [];
  if (st.human && !st.people.some((x) => x.ref)) st.people.push(newPerson({ id: uid('psn'), ref: true, auto: true, name: 'SILHOUETTE 1,80 M', h: 1.8, ry: 0, color: '#8A93A6' }));
  return p;
}
export function newPerson(props = {}) {
  return deepAssign({ id: uid('psn'), name: 'PERSONNE 1', x: 0, y: 0, z: 1, ry: 180, h: 1.75, arms: false, color: '#B8BEC9', visible: true }, props);
}

export const UNIT_SCALE = { m: 1, cm: 0.01, mm: 0.001, in: 0.0254, ft: 0.3048 };

/** Physical size of a surface in metres. assumed = no pitch / cabinet, default pitch used. */
export function surfaceMeters(p, s) {
  const pn = s.panel;
  let mx, my, assumed = false;
  if (s.kind === 'proj') {
    const pw = toNum(s.phys && s.phys.w, 0), ph = toNum(s.phys && s.phys.h, 0);
    if (pw > 0) { mx = pw / s.w; my = ph > 0 ? ph / s.h : mx; return { w: s.w * mx, h: s.h * my, mx, my, assumed: false }; }
  }
  let fixed = null;
  if (pn && pn.cabW && pn.cabH && pn.pxW && pn.pxH) {
    mx = pn.cabW / pn.pxW / 1000; my = pn.cabH / pn.pxH / 1000;
    // v1.50.362: tile size typed in cm (or m) instead of mm — a 500 mm tile entered « 50 » gave a 0.8 m wide screen
    // instead of 8 m. Against the pitch, a ×10 / ×1000 mismatch is a unit slip: the pitch wins and the sheet says so.
    const f = cabUnitFix(pn);
    if (f) { mx *= f.k; my *= f.k; fixed = f.unit; }
  }
  else if (s.pitch > 0) { mx = my = s.pitch / 1000; }
  else { mx = my = ((p.stage && p.stage.pitchDefault) || 3.9) / 1000; assumed = true; }
  return { w: s.w * mx, h: s.h * my, mx, my, assumed, ...(fixed ? { fixed } : {}) };
}
/** v1.50.362: LED tile whose size (mm) disagrees with its pitch by ×10 or ×1000 — { k, unit } to apply, else null. */
export function cabUnitFix(pn) {
  const pitch = toNum(pn && pn.pitch, 0); if (!(pitch > 0) || !pn.cabW || !pn.pxW) return null;
  const r = (pn.cabW / pn.pxW) / pitch;                       // 1 when the tile size is right
  if (r > 0.07 && r < 0.14) return { k: 10, unit: 'cm' };
  if (r > 0.0007 && r < 0.0014) return { k: 1000, unit: 'm' };
  return null;
}

/** Initial 3D placement from the 2D composition: same relative layout, lowest screen bottom at baseY, centred on X = 0, on the plane Z = z. */
export function stageFromComp(p, ids, baseY = 0, z = 0) {
  const list = p.surfaces.filter((s) => ids.includes(s.id));
  if (!list.length) return;
  const rows = list.map((s) => {
    const m = surfaceMeters(p, s);
    const r = ((s.comp.rot % 360) + 360) % 360, swap = r === 90 || r === 270;
    const cz = compSize(s), bw = swap ? cz.h : cz.w, bh = swap ? cz.w : cz.h;
    return { s, m, cx: s.comp.x + bw / 2, cy: s.comp.y + bh / 2, hm: swap ? m.w : m.h, r };
  });
  // composition px -> metres with the median scale, so mixed pitches keep their relative layout
  const ks = rows.map((o) => o.m.mx).sort((a, b) => a - b), k = ks[Math.floor(ks.length / 2)];
  const minX = Math.min(...rows.map((o) => o.cx)), maxX = Math.max(...rows.map((o) => o.cx));
  const midX = (minX + maxX) / 2;
  const bottom = Math.max(...rows.map((o) => o.cy * k + o.hm / 2));
  for (const o of rows) {
    const r3 = (v) => Math.round(v * 1000) / 1000;
    o.s.stage = { ...o.s.stage, placed: true, x: r3((o.cx - midX) * k), y: r3(baseY + bottom - o.cy * k), z, rx: 0, ry: 0, rz: -o.r };
  }
}

/** Local right / up unit vectors of a placed screen (Euler order YXZ, degrees). */
export function stageAxes(st) {
  const d = Math.PI / 180;
  const cx = Math.cos(st.rx * d), sx = Math.sin(st.rx * d), cy = Math.cos(st.ry * d), sy = Math.sin(st.ry * d), cz = Math.cos(st.rz * d), sz = Math.sin(st.rz * d);
  return {
    right: [cz * cy + sz * sx * sy, sz * cx, -cz * sy + sz * sx * cy],
    up: [-sz * cy + cz * sx * sy, cz * cx, sz * sy + cz * sx * cy]
  };
}

/** Move a placed screen along its own axes (metres). */
export function stageOffset(st, alongRight, alongUp) {
  const a = stageAxes(st);
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { ...st, x: r3(st.x + a.right[0] * alongRight + a.up[0] * alongUp), y: r3(st.y + a.right[1] * alongRight + a.up[1] * alongUp), z: r3(st.z + a.right[2] * alongRight + a.up[2] * alongUp) };
}

// ---- 3D assemblies: folding a selection edge to edge, mirroring placements
const D2R_ = Math.PI / 180;
const mmul3 = (A, B) => A.map((r) => [0, 1, 2].map((j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
const mvec3 = (A, v) => A.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
const rotX3 = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[1, 0, 0], [0, c, -s], [0, s, c]]; };
const rotY3 = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, 0, s], [0, 1, 0], [-s, 0, c]]; };
const rotZ3 = (a) => { const c = Math.cos(a), s = Math.sin(a); return [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
/** Rotation matrix of a placement (degrees, Euler order YXZ = three.js). */
export function stageMatrix(st) { return mmul3(mmul3(rotY3((+st.ry || 0) * D2R_), rotX3((+st.rx || 0) * D2R_)), rotZ3((+st.rz || 0) * D2R_)); }
/** Back to YXZ Euler degrees (rounded 0.01°). */
export function stageEuler(R) {
  const cl = (v) => Math.max(-1, Math.min(1, v));
  const rx = Math.asin(-cl(R[1][2]));
  let ry, rz;
  if (Math.abs(R[1][2]) < 0.9999999) { ry = Math.atan2(R[0][2], R[2][2]); rz = Math.atan2(R[1][0], R[1][1]); }
  else { ry = Math.atan2(-R[2][0], R[0][0]); rz = 0; }
  const d = (a) => { let v = Math.round(a / D2R_ * 100) / 100; if (v <= -180) v += 360; if (v > 180) v -= 360; return v === 0 ? 0 : v; };   // no -0
  return { rx: d(rx), ry: d(ry), rz: d(rz) };
}
const r3_ = (v) => { const x = Math.round(v * 1000) / 1000; return x === 0 ? 0 : x; };

/** Fold presets for a chain of screens (angle = deviation from flat, 90 = right angle). */
export const FOLD_PRESETS = {
  l:     { axis: 'v', angle: 90, dir: 'back', pattern: 'same', anchor: 'first' },
  u:     { axis: 'v', angle: 90, dir: 'front', pattern: 'same', anchor: 'mid' },
  box:   { axis: 'v', angle: 90, dir: 'back', pattern: 'same', anchor: 'first' },
  tri:   { axis: 'v', angle: 120, dir: 'back', pattern: 'same', anchor: 'first' },
  zig:   { axis: 'v', angle: 30, dir: 'back', pattern: 'alt', anchor: 'mid' },
  floor: { axis: 'h', angle: 90, dir: 'front', pattern: 'same', anchor: 'first' },
  roof:  { axis: 'h', angle: 90, dir: 'front', pattern: 'same', anchor: 'last' },
  free:  { axis: 'v', angle: 45, dir: 'back', pattern: 'same', anchor: 'first' }
};

/**
 * Fold a chain of screens edge to edge. items = [{ st, w, h }] in chain order (left→right for axis 'v', top→bottom for 'h').
 * The anchor keeps its placement; every other screen hangs on its neighbour's edge, turned by `angle` (deg) about the shared
 * edge: dir 'back' = the free edge goes away from the audience (salient corner), 'front' = towards it.
 * pattern 'alt' alternates the direction at each joint (zigzag). align = 'start' | 'center' | 'end' across the joint
 * (bottom / centre / top for 'v', left / centre / right for 'h'). gap = metres between edges.
 * Returns [{ x, y, z, rx, ry, rz }] in the same order.
 */
export function stageFold(items, opts = {}) {
  const n = items.length;
  const o = { axis: 'v', angle: 90, dir: 'back', pattern: 'same', anchor: 'first', align: 'start', gap: 0, ...opts };
  const ai = typeof o.anchor === 'number' ? Math.max(0, Math.min(n - 1, o.anchor)) : o.anchor === 'last' ? n - 1 : o.anchor === 'mid' ? Math.floor((n - 1) / 2) : 0;
  const R = new Array(n), C = new Array(n);
  // each screen keeps its own quarter turns of roll (composition rotation): the chain is built on frames without them,
  // with the visible width / height (a screen rolled ±90° stands on its side); a small tilt of the anchor is shared
  const roll = (k) => Math.round((+items[k].st.rz || 0) / 90) * 90;
  const side = (k) => Math.abs(roll(k)) % 180 === 90;
  const W = (k) => (side(k) ? items[k].h : items[k].w), H = (k) => (side(k) ? items[k].w : items[k].h);
  R[ai] = mmul3(stageMatrix(items[ai].st), rotZ3(-roll(ai) * D2R_)); C[ai] = [+items[ai].st.x || 0, +items[ai].st.y || 0, +items[ai].st.z || 0];
  const v = o.axis !== 'h';
  const local = v ? rotY3 : rotX3;
  // joint j sits between k = j and j + 1: rotation of j+1 relative to j
  const sign = (j) => (o.dir === 'front' ? -1 : 1) * (o.pattern === 'alt' && j % 2 ? -1 : 1);
  const th = (+o.angle || 0) * D2R_;
  const along = (a, b) => (v ? [a, b, 0] : [b, a, 0]);       // [along chain, across] -> local xyz ('h': chain runs along -y)
  const cross = (k, other) => {                                  // offset across the joint so the chosen edges line up
    const sa = v ? H(k) : W(k), sb = v ? H(other) : W(other);
    const d = (sb - sa) / 2;
    return o.align === 'center' ? 0 : o.align === 'end' ? -d : d;
  };
  const len = (k) => (v ? W(k) : H(k));
  const dirv = v ? 1 : -1;                                       // chain direction in local axis (x for 'v', -y for 'h')
  const place = (from, to, rel) => {                             // rel = rotation of `to` relative to `from`
    R[to] = mmul3(R[from], rel);
    const s = to > from ? 1 : -1;
    const e = along(dirv * s * (len(from) / 2 + (+o.gap || 0)), 0);
    const f = along(dirv * s * len(to) / 2, 0);
    const c = along(0, cross(from, to));
    const a = mvec3(R[from], [e[0] + c[0], e[1] + c[1], 0]), b = mvec3(R[to], f);
    C[to] = [0, 1, 2].map((i) => C[from][i] + a[i] + b[i]);
  };
  for (let k = ai + 1; k < n; k++) place(k - 1, k, local(sign(k - 1) * th));
  for (let k = ai - 1; k >= 0; k--) place(k + 1, k, local(-sign(k) * th));
  return R.map((m, k) => ({ x: r3_(C[k][0]), y: r3_(C[k][1]), z: r3_(C[k][2]), ...stageEuler(mmul3(m, rotZ3(roll(k) * D2R_))) }));
}

/**
 * Mirror a placement across a vertical plane: plane 'x' = left/right about X = at, 'z' = front/back about Z = at.
 * The copy still faces the mirrored direction with its content reading normally (R' = P · R · Mx), so the
 * mirrored screen's left edge is where the source's right edge was: joint angles along the width are reversed.
 */
export function stageMirror(st, plane = 'x', at = 0) {
  const P = plane === 'z' ? [[1, 0, 0], [0, 1, 0], [0, 0, -1]] : [[-1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const Mx = [[-1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const e = stageEuler(mmul3(mmul3(P, stageMatrix(st)), Mx));
  const x = +st.x || 0, z = +st.z || 0;
  return { x: r3_(plane === 'z' ? x : 2 * at - x), y: r3_(+st.y || 0), z: r3_(plane === 'z' ? 2 * at - z : z), ...e, jh: [...(st.jh || [])].reverse() };
}

/**
 * Cabling method of a project (how this crew builds walls), applied to the surfaces with « Appliquer à toutes les surfaces »
 * and to every new surface. mount: flown (cables arrive from the top) | ground (from the bottom); side: left | right;
 * lowLatency: processor low-latency mode (NovaStar / HELIOS: columns only); followData: power circuits take the data path.
 */
/** What a scene holds: LED screens, projection (screens or projectors). */
export function sceneKinds(p) {
  const led = (p.surfaces || []).some((s) => s.kind !== 'proj');
  const proj = (p.surfaces || []).some((s) => s.kind === 'proj') || (p.projectors || []).length > 0;
  return { led, proj, mixed: led && proj };
}
/**
 * Project limited to one kind for an export: 'led' (LED screens, their slices and outputs, no projector) or 'proj'
 * (projection screens, projectors and their outputs). 'all' / empty: the project itself.
 */
export function scopeProject(p, scope) {
  if (!scope || scope === 'all') return p;
  const keep = (s) => (scope === 'proj' ? s.kind === 'proj' : s.kind !== 'proj');
  const surfaces = p.surfaces.filter(keep), ids = new Set(surfaces.map((s) => s.id));
  const slices = p.slices.filter((sl) => ids.has(sl.surfaceId));
  const outIds = new Set(slices.map((sl) => sl.out));
  const projectors = scope === 'proj' ? (p.projectors || []) : [];
  for (const pj of projectors) if (pj.out) outIds.add(pj.out);
  return { ...p, surfaces, slices, outputs: p.outputs.filter((o) => outIds.has(o.id)), projectors };
}
export function newCablingMethod(props = {}) {
  // pFlow / pCorner: own power path when followData is off (power usually starts at the bottom: distribution on the floor)
  // default rules (as LED crews cable): data = serpentine in whole rows from the top left; power = its own path from the
  // top left, by columns cut in even parts (16 high on 10 per circuit → 8 + 8), by rows when a column is under half a
  // circuit (pFlow 'auto', resolved per surface in powerChain)
  return { mount: 'flown', side: 'left', flow: 'rows', pattern: 'serpentine', balance: true, wholeLines: true, lowLatency: false, followData: false, pFlow: 'auto', pCorner: 'tl', ...props };
}
/** Start corner from the method: flown = top, ground = bottom; left / right. */
export function methodStart(m) { return (m.mount === 'ground' ? 'b' : 't') + (m.side === 'right' ? 'r' : 'l'); }
/** Built-in methods (« profils »); users save their own next to these. */
export const CABLING_PRESETS = {
  tour:     { label: 'Tournée — serpentin en lignes entières, départ en haut à gauche ; power en colonnes équilibrées', method: { mount: 'flown', side: 'left', flow: 'rows', pattern: 'serpentine', balance: true, wholeLines: true, lowLatency: false, followData: false, pFlow: 'auto', pCorner: 'tl' } },
  ground:   { label: 'Ground stack — serpentin en lignes entières, départ en bas à gauche ; power en colonnes équilibrées', method: { mount: 'ground', side: 'left', flow: 'rows', pattern: 'serpentine', balance: true, wholeLines: true, lowLatency: false, followData: false, pFlow: 'auto', pCorner: 'bl' } },
  columns:  { label: 'Colonnes entières — un port par colonne(s), départ en haut', method: { mount: 'flown', side: 'left', flow: 'cols', pattern: 'serpentine', balance: true, wholeLines: true, lowLatency: false, followData: false, pFlow: 'auto', pCorner: 'tl' } },
  lowlat:   { label: 'Faible latence (NovaStar / HELIOS) — colonnes obligatoires', method: { mount: 'flown', side: 'left', flow: 'cols', pattern: 'serpentine', balance: true, wholeLines: true, lowLatency: true, followData: false, pFlow: 'auto', pCorner: 'tl' } }
};
/** Data / power settings a method gives to a surface. */
export function methodSurfaceData(m) {
  const start = methodStart(m);
  const flow = m.lowLatency ? 'cols' : m.flow;
  // own power path: always balanced, whole lines (a circuit never restarts mid-column / mid-row)
  const power = m.followData === false ? { flow: m.pFlow || 'auto', pattern: 'serpentine', start: m.pCorner || 'tl', balance: true, wholeLines: true } : { flow, pattern: m.pattern === 'straight' ? 'serpentine' : m.pattern, start, balance: !!m.balance, wholeLines: !!m.wholeLines };
  return { data: { flow, pattern: m.pattern, start, balance: !!m.balance, wholeLines: !!m.wholeLines, mode: 'auto' }, power: { ...power, mode: 'auto' } };
}

export function newProject() {
  const out = newOutput({ name: 'OUTPUT1' });
  const p = {
    format: FILE_FORMAT,
    app: 'Pixel2Pixel',
    name: 'NOUVEAU PROJET',
    composition: { w: 3840, h: 2160, bg: '#000000', physPx: true },   // = Resolume composition size; physPx (v1.50.316): screens with non-square pixels keep their real proportions in the composition
    grid: { size: 128, show: true, snap: true, smart: true, arrow: 10 },
    processor: { type: 'NovaStar', portPx: 650000, portsPerProc: 16, fps: 60, bitDepth: 8, headroom: 90, redundancy: 'none', portLabel: 'P', autoNumber: true, outPerProc: true, noSplit: true },
    power: { voltage: 230, amps: 16, phases: 1, pf: 0.95, basis: 'max', derate: 100, leakMa: 0, rcdMa: 30, chainMax: 0, linkAmps: 0, autoNumber: true, mainsA: 0, multi: 'direct', multiCircuits: 6, multiAmps: 16 },
    cabling: newCablingMethod(),
    syn: newSyn(),       // synoptic (devices, links, groups, pages) — see devices.js
    racks: [],           // rack plans: [{ id, name, u, depth, width, kind, items }]
    style: defaultStyle(),
    outputs: [out],
    surfaces: [],
    slices: [],
    logos: [],           // [{ id, name, data: dataURL }] (data kept out of undo history)
    gradient: newGradient(),
    stage: newStage(),
    projectors: []       // video projectors (see newProjector) — each one feeds from an output
  };
  const main = newSurface({ name: 'MAIN', w: 1920, h: 1024, comp: { x: 960, y: 568 } });
  p.surfaces.push(main);
  p.slices.push(newSlice(main, out.id, { x: 0, y: 0 }));
  // v1.50.203: the user's defaults for new projects (port names, redundancy… saved in the app's settings)
  if (USER_PROJ && USER_PROJ.processor) for (const k of ['portLabel', 'portTpl', 'mbMain', 'mbBackup', 'redundancy']) if (USER_PROJ.processor[k] != null && USER_PROJ.processor[k] !== '') p.processor[k] = USER_PROJ.processor[k];
  // v1.50.338: « Mon studio » — processor family, power, style, composition, grid and synoptic view of new projects
  if (USER_PROJ) {
    const U = USER_PROJ, num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : null);
    if (U.processor && PROCESSORS[U.processor.type]) { p.processor.type = U.processor.type; p.processor.portsPerProc = num(U.processor.portsPerProc) || PROCESSORS[U.processor.type].portsPerProc || p.processor.portsPerProc; }
    if (U.power) { for (const k of ['voltage', 'amps', 'phases']) if (num(U.power[k])) p.power[k] = num(U.power[k]); }
    if (U.style && U.style.vals && typeof U.style.vals === 'object') Object.assign(p.style, JSON.parse(JSON.stringify(U.style.vals)));
    if (U.composition) {
      if (num(U.composition.w)) p.composition.w = Math.round(num(U.composition.w)); if (num(U.composition.h)) p.composition.h = Math.round(num(U.composition.h)); if (/^#[0-9a-f]{6}$/i.test(U.composition.bg || '')) p.composition.bg = U.composition.bg;
      for (const sf of p.surfaces) sf.comp = { ...sf.comp, x: Math.max(0, Math.round((p.composition.w - sf.w) / 2)), y: Math.max(0, Math.round((p.composition.h - sf.h) / 2)) };   // MAIN stays centred
    }
    if (num(U.gridSize)) p.grid.size = Math.round(num(U.gridSize));
    // v1.50.339: synoptic title block of new projects (style, position, logo, drawn by)
    if (U.synMeta && typeof U.synMeta === 'object' && p.syn) { const sm = U.synMeta; p.syn.meta = { ...(p.syn.meta || {}), ...(['simple', 'project', 'none'].includes(sm.cart) ? { cart: sm.cart } : {}), ...(['top', 'br'].includes(sm.pos) ? { pos: sm.pos } : {}), ...(sm.logo != null ? { logo: !!sm.logo } : {}), ...(sm.design ? { design: String(sm.design).slice(0, 80) } : {}) }; }
    if (U.synView) p.syn.opts = { ...p.syn.opts, view: U.synView, simple: U.synView === 'simple' };
  }
  return p;
}
let USER_PROJ = null;
/** Defaults the user keeps for every new project (Mon studio): { processor: { type, portsPerProc, portLabel, portTpl, mbMain, mbBackup, redundancy }, power: { voltage, amps, phases }, style: { key, vals }, composition: { w, h, bg }, gridSize, synView }. */
export function setUserProjectDefaults(v) { USER_PROJ = v && typeof v === 'object' ? v : null; }
export function getUserProjectDefaults() { return USER_PROJ; }

// ------------------------------------------------------------------ queries
export const getSurface = (p, id) => p.surfaces.find((s) => s.id === id);
export const getOutput = (p, id) => p.outputs.find((o) => o.id === id);
export const slicesOfSurface = (p, id) => p.slices.filter((s) => s.surfaceId === id);
export const slicesOfOutput = (p, id) => p.slices.filter((s) => s.out === id);

/** Size of a slice once placed on the output (after rotation). */
export function sliceOut(sl) {
  return { w: sl.ow > 0 ? sl.ow : sl.src.w, h: sl.oh > 0 ? sl.oh : sl.src.h };
}
/** Scale factors output / input (1 = 1:1). */
export function sliceScale(sl) {
  const o = sliceOut(sl);
  return { kx: o.w / sl.src.w, ky: o.h / sl.src.h };
}
export function sliceScaled(sl) {
  const o = sliceOut(sl);
  return Math.abs(o.w - sl.src.w) > 0.5 || Math.abs(o.h - sl.src.h) > 0.5;
}
export const rightAngle = (rot) => Math.abs(((rot % 90) + 90) % 90) < 1e-6 || Math.abs((((rot % 90) + 90) % 90) - 90) < 1e-6;
/** Size of a slice once placed on the output: dw / dh = axis-aligned bounding box of the (scaled, rotated) content. */
export function sliceDims(sl) {
  const o = sliceOut(sl);
  const r = ((sl.rot % 360) + 360) % 360;
  if (r === 90 || r === 270) return { w: sl.src.w, h: sl.src.h, ow: o.w, oh: o.h, dw: o.h, dh: o.w };
  if (r === 0 || r === 180) return { w: sl.src.w, h: sl.src.h, ow: o.w, oh: o.h, dw: o.w, dh: o.h };
  const a = r * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const rd = (v) => Math.round(v * 100) / 100;
  return { w: sl.src.w, h: sl.src.h, ow: o.w, oh: o.h, dw: rd(o.w * c + o.h * s), dh: rd(o.w * s + o.h * c) };
}
/** Resolume-coherent slice name. */
export function sliceName(p, sl) {
  if (sl.name) return sl.name;
  const s = getSurface(p, sl.surfaceId);
  const base = s ? s.name : 'Slice';
  const siblings = slicesOfSurface(p, sl.surfaceId);
  if (siblings.length <= 1) return base;
  return base + ' [' + (siblings.indexOf(sl) + 1) + '/' + siblings.length + ']';
}

/**
 * Split a surface in two along a slice: the slice's band (full height on the left / right edge, or full width on the
 * top / bottom edge) becomes an independent surface, with its own cabinet model, cabling and power; the rest stays.
 * Slices, virtual tiles, composition position and 3D placement follow. Returns { ok, newId } or { error }.
 * error: 'band' (slice is not an edge band), 'whole' (slice covers the whole surface), 'straddle' (another slice
 * of the surface crosses the cut), 'rot' (rotated input selection).
 */
export function detachSlice(p, sliceId, name = '') {
  const sl = p.slices.find((x) => x.id === sliceId);
  const s = sl && getSurface(p, sl.surfaceId);
  if (!sl || !s) return { error: 'none' };
  const r = sl.src;
  if (r.x <= 0 && r.y <= 0 && r.w >= s.w && r.h >= s.h) return { error: 'whole' };
  if (toNum(s.comp && s.comp.rot, 0)) return { error: 'rot' };
  let side = null;
  if (r.y <= 0 && r.h >= s.h) side = r.x <= 0 ? 'l' : r.x + r.w >= s.w ? 'r' : null;
  else if (r.x <= 0 && r.w >= s.w) side = r.y <= 0 ? 't' : r.y + r.h >= s.h ? 'b' : null;
  if (!side) return { error: 'band' };
  const band = { x: Math.max(0, r.x), y: Math.max(0, r.y), w: Math.min(r.w, s.w), h: Math.min(r.h, s.h) };
  if (side === 'l' || side === 'r') { band.y = 0; band.h = s.h; } else { band.x = 0; band.w = s.w; }
  const rest = side === 'l' ? { x: band.w, y: 0, w: s.w - band.w, h: s.h } : side === 'r' ? { x: 0, y: 0, w: s.w - band.w, h: s.h }
    : side === 't' ? { x: 0, y: band.h, w: s.w, h: s.h - band.h } : { x: 0, y: 0, w: s.w, h: s.h - band.h };
  const inside = (a, b) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;
  const sibs = slicesOfSurface(p, s.id);
  for (const x of sibs) if (x !== sl && !inside(x.src, band) && !inside(x.src, rest)) return { error: 'straddle' };
  // tile grid in px so both parts keep the same cabinets (the new part's model can then be changed alone)
  const ti = tileInfo(s);
  const tileMode = s.tile && s.tile.mode === 'count' ? { mode: 'px', tw: ti.tw, th: ti.th } : null;
  // continuous test pattern: both parts remember their place in the original screen (kept through further splits)
  const jo = s.joint && s.joint.w > 0 ? s.joint : null;
  const J0 = jo ? { id: jo.id, x: +jo.x || 0, y: +jo.y || 0, w: jo.w, h: jo.h, name: jo.name || s.name } : { id: uid('jnt'), x: 0, y: 0, w: s.w, h: s.h, name: s.name };
  const ns = JSON.parse(JSON.stringify(s));
  ns.id = uid('scr');
  if (ns.style) for (const k of ['logoSlots', 'textSlots']) if (Array.isArray(ns.style[k])) ns.style[k] = ns.style[k].map((x) => ({ ...x, id: uid(k === 'logoSlots' ? 'lgs' : 'txt') }));
  ns.name = name || (s.name + (side === 'l' || side === 't' ? ' A' : ' B'));
  ns.w = band.w; ns.h = band.h;
  const csS = compScale(s);   // v1.50.316: LED px offsets -> composition px
  ns.comp = { ...s.comp, x: s.comp.x + Math.round(band.x * csS.sx), y: s.comp.y + Math.round(band.y * csS.sy) };
  if (tileMode) { ns.tile = { ...ns.tile, ...tileMode }; }
  // virtual tiles: re-index when the cut falls on the cabinet grid, else cleared on both parts
  const vt = s.virtual || [];
  const aligned = ti.integer && band.x % ti.tw === 0 && band.y % ti.th === 0 && rest.x % ti.tw === 0 && rest.y % ti.th === 0 && band.w % ti.tw === 0 && band.h % ti.th === 0;
  const shiftV = (box) => vt.map((k) => k.split(',').map(Number)).filter(([c, rr]) => c * ti.tw >= box.x && c * ti.tw < box.x + box.w && rr * ti.th >= box.y && rr * ti.th < box.y + box.h)
    .map(([c, rr]) => `${c - box.x / ti.tw},${rr - box.y / ti.th}`);
  ns.virtual = aligned ? shiftV(band) : [];
  const restV = aligned ? shiftV(rest) : [];
  const shiftS = (box) => { const o = {}; if (!aligned) return o; for (const [k, id] of Object.entries(s.shapes || {})) { const [c, rr] = k.split(',').map(Number); if (c * ti.tw >= box.x && c * ti.tw < box.x + box.w && rr * ti.th >= box.y && rr * ti.th < box.y + box.h) o[`${c - box.x / ti.tw},${rr - box.y / ti.th}`] = id; } return o; };
  ns.shapes = shiftS(band); const restS = shiftS(rest);
  // joint angles of curved screens: keep the joints of each part when the cut is on the grid
  const cutJ = (arr, from, count) => (Array.isArray(arr) ? arr.slice(from, from + Math.max(0, count - 1)) : []);
  if (s.stage) {
    const bc = Math.round(band.w / ti.tw), br = Math.round(band.h / ti.th), rc = Math.round(rest.w / ti.tw), rr = Math.round(rest.h / ti.th);
    const bc0 = Math.round(band.x / ti.tw), br0 = Math.round(band.y / ti.th), rc0 = Math.round(rest.x / ti.tw), rr0 = Math.round(rest.y / ti.th);
    ns.stage.jh = aligned ? cutJ(s.stage.jh, bc0, bc) : []; ns.stage.jv = aligned ? cutJ(s.stage.jv, br0, br) : [];
    s.stage.jh = aligned ? cutJ(s.stage.jh, rc0, rc) : []; s.stage.jv = aligned ? cutJ(s.stage.jv, rr0, rr) : [];
    // 3D: each part keeps its place on the original screen plane
    if (s.stage.placed) {
      const m = surfaceMeters(p, s), R = stageMatrix(s.stage);
      const at = (box) => { const d = mvec3(R, [(box.x + box.w / 2 - s.w / 2) * m.mx, -(box.y + box.h / 2 - s.h / 2) * m.my, 0]); return { x: s.stage.x + d[0], y: s.stage.y + d[1], z: s.stage.z + d[2] }; };
      const rd = (v) => Math.round(v * 1000) / 1000;
      const a = at(band), b = at(rest);
      ns.stage.x = rd(a.x); ns.stage.y = rd(a.y); ns.stage.z = rd(a.z);
      s.stage.x = rd(b.x); s.stage.y = rd(b.y); s.stage.z = rd(b.z);
    }
  }
  // slices follow their part
  for (const x of sibs) {
    if (x === sl || inside(x.src, band)) { x.surfaceId = ns.id; x.src = { x: x.src.x - band.x, y: x.src.y - band.y, w: Math.min(x.src.w, band.w), h: Math.min(x.src.h, band.h) }; if (x === sl) x.src = { x: 0, y: 0, w: band.w, h: band.h }; }
    else { x.src = { ...x.src, x: x.src.x - rest.x, y: x.src.y - rest.y }; }
  }
  ns.joint = { id: J0.id, x: J0.x + band.x, y: J0.y + band.y, w: J0.w, h: J0.h, name: J0.name, on: jo ? jo.on !== false : true };
  s.joint = { id: J0.id, x: J0.x + rest.x, y: J0.y + rest.y, w: J0.w, h: J0.h, name: J0.name, on: jo ? jo.on !== false : true };
  if (!s.group) { s.group = J0.name; ns.group = J0.name; }   // v1.50.314: the pieces of a screen form its group (screen lists, exports)
  s.w = rest.w; s.h = rest.h;
  s.comp = { ...s.comp, x: s.comp.x + Math.round(rest.x * csS.sx), y: s.comp.y + Math.round(rest.y * csS.sy) };
  if (tileMode) s.tile = { ...s.tile, ...tileMode };
  s.virtual = restV; s.shapes = restS;
  const i = p.surfaces.indexOf(s);
  p.surfaces.splice(side === 'l' || side === 't' ? i : i + 1, 0, ns);   // list order follows the screen (left / top part first)
  return { ok: true, newId: ns.id, side };
}

// ------------------------------------------------------------------ pieces of one screen (split / several models)
/** Key shared by the pieces of one original screen (« Séparer » or « plusieurs modèles »), or null. */
export function jointKey(s) {
  const j = s && s.joint;
  if (!j || !(j.w > 0)) return null;
  return j.id ? 'j:' + j.id : s.mix ? 'm:' + s.mix : null;
}
/**
 * v1.50.314 — keeps the continuous test pattern of a screen made of several pieces (« plusieurs modèles » / Séparer) right
 * after any change: the frame of the whole screen comes from the pieces (laid side by side in the composition: their
 * places there; else their offsets), so a piece made taller / wider, a piece removed or a duplicated screen re-sized no
 * longer leaves the pattern at the original size. With the pattern over the whole screen, the pieces also share one set
 * of colours: the piece whose colours just changed gives them to the others (`prevColors`: id -> JSON before the edit),
 * else the first piece's. Returns true when something changed.
 */
export function fixJoints(p, prevColors = null) {
  let changed = false;
  const groups = new Map();
  for (const s of p.surfaces || []) { const k = jointKey(s); if (k) { if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); } }
  const setJ = (s, x, y, w, h) => {
    const j = s.joint; x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
    if (j.x !== x || j.y !== y || j.w !== w || j.h !== h) { s.joint = { ...j, x, y, w, h }; changed = true; }
  };
  for (const list of groups.values()) {
    if (list.length === 1) { const s = list[0]; setJ(s, 0, 0, s.w, s.h); continue; }
    // v1.50.316: composition px may differ from LED px (open cabinets): the joint stays in LED px (same scale for all pieces)
    const sc0 = list[0].comp ? compScale(list[0]) : { sx: 1, sy: 1 };
    const flat = list.every((s) => s.comp && !(+s.comp.rot) && !s.comp.flip && !s.noComp && compScale(s).sx === sc0.sx && compScale(s).sy === sc0.sy);
    let done = false;
    if (flat) {   // pieces side by side in the composition: the screen is their bounding box there
      const cz = (s) => compSize(s);
      const x0 = Math.min(...list.map((s) => s.comp.x)), y0 = Math.min(...list.map((s) => s.comp.y));
      const x1 = Math.max(...list.map((s) => s.comp.x + cz(s).w)), y1 = Math.max(...list.map((s) => s.comp.y + cz(s).h));
      const area = list.reduce((a, s) => a + cz(s).w * cz(s).h, 0);
      if (Math.abs(area - (x1 - x0) * (y1 - y0)) <= 0.01 * area + 4) { for (const s of list) setJ(s, (s.comp.x - x0) / sc0.sx, (s.comp.y - y0) / sc0.sy, (x1 - x0) / sc0.sx, (y1 - y0) / sc0.sy); done = true; }
    }
    if (!done) {   // elsewhere: each piece keeps its offset, the frame covers them all
      const ox = Math.min(...list.map((s) => +s.joint.x || 0)), oy = Math.min(...list.map((s) => +s.joint.y || 0));
      const W = Math.max(...list.map((s) => (+s.joint.x || 0) - ox + s.w)), H = Math.max(...list.map((s) => (+s.joint.y || 0) - oy + s.h));
      for (const s of list) setJ(s, (+s.joint.x || 0) - ox, (+s.joint.y || 0) - oy, W, H);
    }
    // the pattern runs over the whole screen or piece by piece — the same for every piece: the piece just switched
    // gives its choice to the others; pieces left in two states (older versions) run over the whole screen
    const states = new Set(list.map((s) => s.joint.on !== false));
    if (states.size > 1) {
      const sw = prevColors && list.find((s) => prevColors.has('on:' + s.id) && prevColors.get('on:' + s.id) !== (s.joint.on !== false));
      const v = sw ? sw.joint.on !== false : true;
      for (const s of list) if ((s.joint.on !== false) !== v) { s.joint = { ...s.joint, on: v }; changed = true; }
    }
    // one set of colours for a screen whose pattern runs over all its pieces
    const on = list.filter((s) => s.joint.on !== false && s.colors);
    if (on.length > 1) {
      const sig = (s) => JSON.stringify([s.colors, s.pattern]);
      const src = (prevColors && on.find((s) => prevColors.has(s.id) && prevColors.get(s.id) !== sig(s))) || on[0];
      for (const s of on) if (s !== src && sig(s) !== sig(src)) { s.colors = JSON.parse(JSON.stringify(src.colors)); s.pattern = src.pattern; changed = true; }
    }
  }
  return changed;
}
/** Pieces of the same original screen (the screen itself included). */
export function jointSiblings(p, s) {
  const k = jointKey(s);
  if (!k || !p || !Array.isArray(p.surfaces)) return [s];
  const out = p.surfaces.filter((x) => x === s || jointKey(x) === k);
  return out.includes(s) ? out : [s, ...out];
}
/**
 * v1.50.266 — name shown on a piece's test pattern: the original name while every piece still starts with it; once
 * the pieces were renamed (or duplicated and renamed), the common start of their names; else the piece's own name.
 */
export function jointLabelName(p, s) {
  const j = s && s.joint;
  const base = (j && j.name) || (s && s.name) || '';
  const names = jointSiblings(p, s).map((x) => String(x.name || ''));
  if (base && names.every((n) => n.startsWith(base))) return base;
  let pre = names[0] || '';
  for (const n of names) { let i = 0; while (i < pre.length && i < n.length && pre[i] === n[i]) i++; pre = pre.slice(0, i); }
  pre = pre.replace(/[\s\-_–—·.,/]+$/, '');
  return names.length > 1 && pre.length >= 2 ? pre : (s && s.name) || base;
}
/**
 * v1.50.266 — cabinet offset of a piece in its original screen, counted in real cabinets of the pieces before it
 * (so 2 rows of 500×1000 above a 500×500 row make it row 3, not row 5). Along the piece's top row (columns) and its
 * left column (rows); a gap with no piece counts in this piece's cabinets. { oc, or, cols, rows } (totals across).
 */
export function jointCabGrid(p, s) {
  const j = s && s.joint;
  const ti = tileInfo(s);
  if (!j || !(j.w > 0) || !(j.h > 0)) return { oc: 0, or: 0, cols: ti.cols, rows: ti.rows };
  // v1.50.316: the composition copy of a screen (s._led) is scaled: work in LED pixels like its sections
  const kx = s._led ? s.w / s._led.w : 1, ky = s._led ? s.h / s._led.h : 1;
  const me = { x: (+j.x || 0) / kx, y: (+j.y || 0) / ky, w: s.w / kx, h: s.h / ky };
  let lc = 0, lw = 0, rc = 0, rw = 0, ur = 0, uh = 0, dr = 0, dh = 0;
  for (const x of jointSiblings(p, s)) {
    if (x === s || !x.joint || x.joint.on === false) continue;
    const r = { x: +x.joint.x || 0, y: +x.joint.y || 0, w: x.w, h: x.h }, t = tileInfo(x);
    if (me.y + 0.5 >= r.y && me.y + 0.5 < r.y + r.h) {
      if (r.x + r.w <= me.x + 0.5) { lc += t.cols; lw += r.w; } else if (r.x >= me.x + me.w - 0.5) { rc += t.cols; rw += r.w; }
    }
    if (me.x + 0.5 >= r.x && me.x + 0.5 < r.x + r.w) {
      if (r.y + r.h <= me.y + 0.5) { ur += t.rows; uh += r.h; } else if (r.y >= me.y + me.h - 0.5) { dr += t.rows; dh += r.h; }
    }
  }
  const gap = (len, k) => Math.max(0, Math.round(len / k));
  const tw = ti.tw / kx, th = ti.th / ky, JW = +j.w / kx, JH = +j.h / ky;
  const oc = lc + gap(me.x - lw, tw), or = ur + gap(me.y - uh, th);
  const cols = oc + ti.cols + rc + gap(JW - me.x - me.w - rw, tw), rows = or + ti.rows + dr + gap(JH - me.y - me.h - dh, th);
  return { oc, or, cols, rows };
}

// ------------------------------------------------------------------ motorisation (servo hoists, tracks, turntables)
/** Axes a motor can drive: translations in metres, rotations in degrees (stage frame, audience at +Z). */
export const MOTION_AXES = ['y', 'x', 'z', 'ry', 'rx', 'rz'];
export const isRotAxis = (a) => a === 'rx' || a === 'ry' || a === 'rz';
/** Axes a motorised item can use: a screen on a rail only goes up / down (hoists) or along the rail (track). */
export const RAIL_MOTION_AXES = ['y', 'railOffset'];
export function motionAxesFor(item) { return item && item.stage && item.stage.rail ? RAIL_MOTION_AXES : MOTION_AXES; }
/** Object holding the placement values of a motorised item: a surface's stage block, or the 3D model itself. */
export function motionHolder(p, key) {
  if (!key) return null;
  const id = key.slice(2);
  if (key.startsWith('s:')) { const s = getSurface(p, id); return s ? s.stage : null; }
  if (key.startsWith('m:')) return ((p.stage && p.stage.models) || []).find((m) => m.id === id) || null;
  return null;
}
export function motionItem(p, key) {
  const id = key.slice(2);
  return key.startsWith('s:') ? getSurface(p, id) : ((p.stage && p.stage.models) || []).find((m) => m.id === id) || null;
}
/** New axis around the current position (butées: −0 / +3 m, or ±0 / +45°). */
export function newMotionAxis(holder, axis = 'y') {
  const v = toNum(holder && holder[axis], 0), rot = isRotAxis(axis);
  const span = rot ? 45 : axis === 'railOffset' ? 2 : 3;
  return { id: uid('ax'), axis, min: Math.round(v * 1000) / 1000, max: Math.round((v + span) * 1000) / 1000, speed: rot ? 10 : 0.2 };
}
/** Every motorised item of the project: [{ key, name, item, holder, axes }]. */
export function motionObjects(p) {
  const out = [];
  for (const s of p.surfaces || []) {
    if (!(s.motion && s.motion.on && (s.motion.axes || []).length)) continue;
    // on a rail, only the hoist height and the position along the rail move
    const axes = s.stage.rail ? s.motion.axes.filter((a) => RAIL_MOTION_AXES.includes(a.axis)) : s.motion.axes;
    if (axes.length) out.push({ key: 's:' + s.id, name: s.name, item: s, holder: s.stage, axes });
  }
  for (const m of (p.stage && p.stage.models) || []) if (m.motion && m.motion.on && (m.motion.axes || []).length) out.push({ key: 'm:' + m.id, name: m.name, item: m, holder: m, axes: m.motion.axes });
  return out;
}
const axLo = (a) => Math.min(toNum(a.min, 0), toNum(a.max, 0)), axHi = (a) => Math.max(toNum(a.min, 0), toNum(a.max, 0));
/** Keep every motorised axis between its virtual limits (butées). Returns the number of values moved. */
export function clampMotion(p) {
  let n = 0;
  for (const o of motionObjects(p)) for (const a of o.axes) {
    const v = toNum(o.holder[a.axis], 0), c = Math.min(axHi(a), Math.max(axLo(a), v));
    if (c !== v) { o.holder[a.axis] = c; n++; }
  }
  return n;
}
/** Current position of every motorised axis: { key: { axis: value } }. */
export function motionSnapshot(p) {
  const res = {};
  for (const o of motionObjects(p)) { res[o.key] = {}; for (const a of o.axes) res[o.key][a.axis] = toNum(o.holder[a.axis], 0); }
  return res;
}
/** Travel time (s) from the current positions to a cue: the fade, or longer when a motor's max speed asks for it. */
export function motionTravel(p, target, fade = 0) {
  let t = Math.max(0, toNum(fade, 0));
  for (const o of motionObjects(p)) {
    const tg = target && target[o.key]; if (!tg) continue;
    for (const a of o.axes) {
      if (!(a.axis in tg)) continue;
      const d = Math.abs(Math.min(axHi(a), Math.max(axLo(a), toNum(tg[a.axis], 0))) - toNum(o.holder[a.axis], 0));
      const v = Math.max(1e-6, toNum(a.speed, 0.2));
      // trapezoid-like S-curve: the average speed is 2/3 of the max speed
      t = Math.max(t, d / v * 1.5);
    }
  }
  return t;
}
/** Smooth acceleration / deceleration of a hoist (0..1 → 0..1). */
export function motionEase(u) { u = Math.min(1, Math.max(0, u)); return u * u * u * (u * (u * 6 - 15) + 10); }

/** Input Selection of a slice in composition space (unrotated surface assumed for axis-aligned export). */
export function sliceInputRect(p, sl) {
  const s = getSurface(p, sl.surfaceId);
  return { x: (s ? s.comp.x : 0) + sl.src.x, y: (s ? s.comp.y : 0) + sl.src.y, w: sl.src.w, h: sl.src.h, rot: s ? s.comp.rot : 0 };
}

/** Corners TL, TR, BR, BL of the slice content on its output (scale + free rotation + mirror). */
export function sliceQuad(sl) {
  const d = sliceDims(sl);
  const cx = sl.x + d.dw / 2, cy = sl.y + d.dh / 2;
  const a = (sl.rot || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([ux, uy]) => {
    let px = ux * d.ow / 2; const py = uy * d.oh / 2;
    if (sl.flip) px = -px;
    return { x: cx + px * c - py * s, y: cy + px * s + py * c };
  });
}
/** Separating-axis overlap depth of two convex quads (px), 0 = no overlap. */
export function quadOverlap(A, B) {
  let depth = Infinity;
  for (const [P, Q] of [[A, B], [B, A]]) {
    for (let i = 0; i < P.length; i++) {
      const s0 = P[i], e0 = P[(i + 1) % P.length];
      const len = Math.hypot(e0.x - s0.x, e0.y - s0.y); if (len < 1e-9) continue;
      const nx = (e0.y - s0.y) / len, ny = -(e0.x - s0.x) / len;
      const proj = (pts) => { let lo = Infinity, hi = -Infinity; for (const v of pts) { const dd = v.x * nx + v.y * ny; lo = Math.min(lo, dd); hi = Math.max(hi, dd); } return [lo, hi]; };
      const [p0, p1] = proj(P), [q0, q1] = proj(Q);
      const gap = Math.min(p1, q1) - Math.max(p0, q0);
      if (gap <= 0) return 0;
      depth = Math.min(depth, gap);
    }
  }
  return Number.isFinite(depth) ? depth : 0;
}

export function sliceRect(sl) {
  const d = sliceDims(sl);
  return { x: sl.x, y: sl.y, w: d.dw, h: d.dh };
}

/** Virtual-tile keys mapped onto another screen: 'same' | 'h' (mirror left/right) | 'v' (mirror top/bottom) | 'hv'.
 *  The target grid decides the mirror axis (keys outside it are dropped). */
// ------------------------------------------------------------------ custom cabinet shapes (v1.50.234)
/** Kept part of the cabinet, polygon in unit coordinates (0..1, y down). Families: half, quarter, tri (right triangle,
 *  half cabinet), tri2 (sharp triangle, legs 1 × ½), arc (quarter disc = rounded corner of radius one cabinet). */
export const CAB_SHAPES = (() => {
  const S = {}, C = { tl: [0, 0], tr: [1, 0], bl: [0, 1], br: [1, 1] };
  const add = (id, fam, pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } S[id] = { id, fam, pts, area: Math.abs(a) / 2 }; };
  add('hl', 'half', [[0, 0], [0.5, 0], [0.5, 1], [0, 1]]); add('hr', 'half', [[0.5, 0], [1, 0], [1, 1], [0.5, 1]]);
  add('ht', 'half', [[0, 0], [1, 0], [1, 0.5], [0, 0.5]]); add('hb', 'half', [[0, 0.5], [1, 0.5], [1, 1], [0, 1]]);
  for (const [k, [x, y]] of Object.entries(C)) {
    const qx = x ? 0.5 : 0, qy = y ? 0.5 : 0;
    add('q' + k, 'quarter', [[qx, qy], [qx + 0.5, qy], [qx + 0.5, qy + 0.5], [qx, qy + 0.5]]);
    const ox = 1 - x, oy = 1 - y;                                   // opposite corner
    add('t' + k, 'tri', [[x, y], [ox, y], [x, oy]]);                 // right angle at corner k
    add('v' + k, 'tri2', [[x, y], [x + (ox - x) / 2, y], [x, oy]]);  // sharp, tall: full height, half width
    add('w' + k, 'tri2', [[x, y], [ox, y], [x, y + (oy - y) / 2]]);  // sharp, flat: full width, half height
    // rounded corner k: quarter disc of radius 1 centred on the opposite corner (arc from one side to the other)
    const arc = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI / 2; arc.push([ox + (x - ox) * Math.cos(a), oy + (y - oy) * Math.sin(a)]); }
    add('a' + k, 'arc', [...arc, [ox, oy]]);
  }
  return S;
})();
export const CAB_SHAPE_FAMS = ['half', 'quarter', 'tri', 'tri2', 'arc'];
/** Families offered by the cabinet model (library column « Formes disponibles »), or null = all (generic). */
export function panelShapeFams(pn) {
  const raw = pn && pn.shapes; if (!raw) return null;
  const words = String(raw).toLowerCase().split(/[,;/|+]+/).map((w) => w.trim()).filter(Boolean), out = new Set();
  for (const w of words) {
    if (/^(half|demi)/.test(w)) out.add('half');
    else if (/^(quarter|quart)/.test(w)) out.add('quarter');
    else if (/(sharp|pointu|tri2|aigu)/.test(w)) out.add('tri2');
    else if (/^(tri|triang)/.test(w)) out.add('tri');
    else if (/(arc|radius|rayon|arrondi|courbe|curve)/.test(w)) out.add('arc');
  }
  return out.size ? CAB_SHAPE_FAMS.filter((f) => out.has(f)) : null;
}
/** Share of a full cabinet (area) at tile c, r: 1, the custom shape's area, 0 for a virtual tile. */
export function tileFrac(s, c, r) {
  const k = c + ',' + r;
  if ((s.virtual || []).includes(k)) return 0;
  const sh = s.shapes && CAB_SHAPES[s.shapes[k]];
  return sh ? sh.area : 1;
}
/** Cabinet equivalents of a list of tiles [{ c, r }] (custom shapes count by their area). */
export function tileUnits(s, list) { let u = 0; for (const tl of list || []) u += tileFrac(s, tl.c, tl.r); return u; }
/** Cabinet equivalents of the whole screen. */
export function screenUnits(s) {
  const ti = tileInfo(s); let u = ti.total;
  for (const [k, id] of Object.entries(s.shapes || {})) { const [c, r] = k.split(',').map(Number); const sh = CAB_SHAPES[id]; if (sh && c < ti.cols && r < ti.rows && !(s.virtual || []).includes(k)) u -= 1 - sh.area; }
  return u;
}
/** Mirror a shape id: 'h' (left ↔ right), 'v' (top ↔ bottom), 'hv'. */
export function mirrorShape(id, mode) {
  if (!id || mode === 'same') return id;
  const swH = (x) => x.replace(/l$/, '#').replace(/r$/, 'l').replace(/#$/, 'r'), swV = (x) => x.replace(/^(.)t/, '$1#').replace(/^(.)b/, '$1t').replace(/^(.)#/, '$1b');
  let out = id;
  if (id === 'hl' || id === 'hr') { if (mode !== 'v') out = id === 'hl' ? 'hr' : 'hl'; return out; }
  if (id === 'ht' || id === 'hb') { if (mode !== 'h') out = id === 'ht' ? 'hb' : 'ht'; return out; }
  if (mode === 'h' || mode === 'hv') out = swH(out);
  if (mode === 'v' || mode === 'hv') out = swV(out);
  return CAB_SHAPES[out] ? out : id;
}
/** Shapes of src mapped onto dst (same indexes or mirrored), like mapVirtual. */
export function mapShapes(shapes, src, dst, mode = 'same') {
  const td = tileInfo(dst || src), out = {};
  for (const [k, id] of Object.entries(shapes || {})) {
    let [c, r] = k.split(',').map(Number);
    if (mode === 'h' || mode === 'hv') c = td.cols - 1 - c;
    if (mode === 'v' || mode === 'hv') r = td.rows - 1 - r;
    if (c >= 0 && r >= 0 && c < td.cols && r < td.rows) out[c + ',' + r] = mirrorShape(id, mode);
  }
  return out;
}
export function mapVirtual(keys, src, dst, mode = 'same') {
  const td = tileInfo(dst || src);
  const out = new Set();
  for (const k of keys || []) {
    let [c, r] = k.split(',').map(Number);
    if (mode === 'h' || mode === 'hv') c = td.cols - 1 - c;
    if (mode === 'v' || mode === 'hv') r = td.rows - 1 - r;
    if (c >= 0 && r >= 0 && c < td.cols && r < td.rows) out.add(c + ',' + r);
  }
  return [...out];
}
/** Real (non-virtual) tiles of a screen as a few rectangles, in screen px: row runs merged with identical runs below
 *  (an L-shaped screen → 2 rectangles). Used by the Resolume export « cut on the real tiles ». */
export function realRects(s) {
  const ti = tileInfo(s), virt = new Set(s.virtual || []);
  if (!virt.size) return [{ x: 0, y: 0, w: s.w, h: s.h }];
  const X = (c) => Math.min(s.w, Math.round(c * ti.tw)), Y = (r) => Math.min(s.h, Math.round(r * ti.th));
  const rects = []; let open = [];                 // open: { c0, c1, r0 } runs still growing downwards
  for (let r = 0; r <= ti.rows; r++) {
    const runs = [];
    if (r < ti.rows) { let c0 = -1; for (let c = 0; c <= ti.cols; c++) { const real = c < ti.cols && !virt.has(c + ',' + r); if (real && c0 < 0) c0 = c; if (!real && c0 >= 0) { runs.push([c0, c]); c0 = -1; } } }
    const next = [];
    for (const o of open) {
      const i = runs.findIndex(([a, b]) => a === o.c0 && b === o.c1);
      if (i >= 0) { next.push(o); runs.splice(i, 1); } else rects.push({ x: X(o.c0), y: Y(o.r0), w: X(o.c1) - X(o.c0), h: Y(r) - Y(o.r0) });
    }
    for (const [a, b] of runs) next.push({ c0: a, c1: b, r0: r });
    open = next;
  }
  return rects;
}

/** Tile geometry of a screen. */
export function tileInfo(s) {
  const t = s.tile || {};
  let tw, th, cols, rows;
  if (t.mode === 'count') {
    cols = Math.max(1, toInt(t.cols, 1)); rows = Math.max(1, toInt(t.rows, 1));
    tw = s.w / cols; th = s.h / rows;
  } else if (t.mode === 'none') {
    cols = 1; rows = 1; tw = s.w; th = s.h;
  } else {
    tw = Math.max(1, toNum(t.tw, 128)); th = Math.max(1, toNum(t.th, 128));
    cols = Math.ceil(s.w / tw - 1e-6); rows = Math.ceil(s.h / th - 1e-6);
  }
  const partial = s.kind !== 'proj' && t.mode === 'px' && (s.w % tw !== 0 || s.h % th !== 0);
  const integer = Number.isInteger(tw) && Number.isInteger(th);
  return { tw, th, cols, rows, partial, integer, total: cols * rows - (s.virtual ? s.virtual.length : 0) };
}

export function physicalSize(s) {
  if (s.kind === 'proj' && s.phys && s.phys.w > 0) { const f = (m) => (Math.round(m * 100) / 100).toString().replace('.', ',') + 'm'; return f(s.phys.w) + ' × ' + f(s.phys.h || s.phys.w * s.h / s.w); }
  const pn = s.panel;
  const useCab = pn && pn.cabW && pn.cabH && pn.pxW && pn.pxH;
  if (!useCab && (!s.pitch || s.pitch <= 0)) return null;
  const fmt = (m) => (Math.round(m * 100) / 100).toString().replace('.', ',') + 'm';
  if (useCab) return fmt(s.w / pn.pxW * pn.cabW / 1000) + ' × ' + fmt(s.h / pn.pxH * pn.cabH / 1000);
  const f = (v) => {
    const m = v * s.pitch / 1000;
    return (Math.round(m * 100) / 100).toString().replace(/\.0+$/, '').replace('.', ',') + 'm';
  };
  return f(s.w) + ' × ' + f(s.h);
}

// ------------------------------------------------------------------ normalisation / migration
function deepAssign(target, src) {
  for (const k of Object.keys(src || {})) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && target[k] && typeof target[k] === 'object' && !Array.isArray(target[k])) {
      deepAssign(target[k], v);
    } else {
      target[k] = v;
    }
  }
  return target;
}

// keys that stay project-wide (output level)
export const GLOBAL_STYLE_KEYS = ['blendView', 'info', 'infoScale', 'infoColor', 'infoBg', 'footer', 'footerTemplate', 'footerScale', 'footerColor', 'footerCorner', 'footerLogo', 'footerLogoId'];

/** Effective style of a surface = project style + surface overrides. */
/** Style of a surface as stored: project style + its own overrides (what the panels edit). */
export function effStyleRaw(p, s) {
  const o = s && s.style;
  if (!o || !Object.keys(o).length) return p.style;
  const r = { ...p.style, ...o };
  for (const k of GLOBAL_STYLE_KEYS) r[k] = p.style[k];
  r.anim = { ...p.style.anim, ...(o.anim || {}) };
  return r;
}
// Display layers (v1.50.34): project-wide master switches over the look, toggled from « Affichage » / Alt+1…9 and saved
// in presets. They never touch the stored settings: switching a layer back on restores the look exactly as it was.
export const DISP_LAYERS = ['map', 'guides', 'labels', 'num', 'cabling', 'power', 'anim', 'logos', 'info'];
const DISP_OFF = {
  guides: { grid: false, tileX: false, tileMarks: 'none', outerCircles: false, diagonals: false, circle: false, cornerCircles: false, axis: false, cornerMarkers: false },
  labels: { labelShape: 'none', showName: false, showSize: false, showPhysical: false },
  logos: { logoSlots: [], textSlots: [] },
  info: { info: false, footer: false }
};
export function dispOf(p) { return (p && p.style && p.style.disp) || {}; }
/** Is a display layer shown? map / guides / labels / logos / info: master switch (on by default); num / cabling / power / anim: the project setting. */
export function layerOn(p, k) {
  const st = p.style, d = dispOf(p);
  if (k === 'num') return !!st.numbering && st.numbering !== 'none';
  if (k === 'cabling') return !!st.cabling;
  if (k === 'power') return !!st.powerPath;
  if (k === 'anim') return !!(st.anim && st.anim.enabled);
  return d[k] !== false;
}
/** v1.50.306: is a test animation running somewhere — the project's, or one switched on for some screens only
 *  (Apparence › Animation with screens selected writes s.style.anim). The render loops, the 3D overlay and the
 *  projectors use this, not p.style.anim.enabled alone. */
export function anyAnim(p) {
  if (!p) return false;
  if (p.style && p.style.anim && p.style.anim.enabled) return true;
  return (p.surfaces || []).some((s) => s.visible !== false && s.style && s.style.anim && s.style.anim.enabled === true);
}
export function effStyle(p, s) {
  const r0 = effStyleRaw(p, s), d = dispOf(p);
  if (d.map !== false && d.guides !== false && d.labels !== false && d.logos !== false && d.info !== false) return r0;
  const r = { ...r0 };
  if (d.map === false) r.mapOff = true;
  for (const k of ['guides', 'labels', 'logos', 'info']) if (d[k] === false) Object.assign(r, DISP_OFF[k]);
  return r;
}

function migrateStyle(st) {
  if (!st) return st;
  delete st.circleMode; delete st.useLogoInLabel;
  for (const k of ['logoCorner', 'logoSize', 'logoMax', 'logoOpacity', 'logoMargin']) delete st[k];
  if (Array.isArray(st.logoSlots)) st.logoSlots = st.logoSlots.map((x) => newLogoSlot(x));
  if (Array.isArray(st.textSlots)) st.textSlots = st.textSlots.map((x) => newTextSlot(x));
  return st;
}

/** Fill missing fields so older / hand-edited files keep working. */
/** v1.60.0: drop a screen's style overrides that equal the project value (no visual change). A mire applied to
 *  selected screens used to copy the whole look on each screen, and then the project switches (names, grid…) did
 *  nothing on them. Returns the number of overrides removed. */
export function pruneStyleOverrides(p) {
  let n = 0; const g = (p && p.style) || {};
  for (const s of (p && p.surfaces) || []) {
    if (!s.style) continue;
    for (const k of Object.keys(s.style)) if (k in g && JSON.stringify(s.style[k]) === JSON.stringify(g[k])) { delete s.style[k]; n++; }
  }
  return n;
}
export function normalizeProject(raw) {
  const base = newProject();
  if (raw && raw._views && !raw.viewerOnly) { raw = { ...raw }; delete raw._views; }   // plans drawn for the Viewer: rebuilt at each save, never edited
  const p = {
    ...base,
    ...raw,
    composition: { ...base.composition, ...(raw.composition || {}) },
    grid: { ...base.grid, ...(raw.grid || {}) },
    processor: { ...base.processor, ...(raw.processor || {}), ...(raw.processor && !('headroom' in raw.processor) ? { headroom: 100 } : {}) },   // older files: no headroom (same ports as before)
    power: { ...base.power, ...(raw.power || {}), ...(raw.power && !('autoNumber' in raw.power) ? { autoNumber: false } : {}) },   // older files: circuits numbered per screen
    cabling: newCablingMethod(raw.cabling ? { wholeLines: false, followData: true, pFlow: 'rows', pCorner: 'bl', ...raw.cabling } : {}),   // a saved method keeps its older defaults
    syn: newSyn(raw.syn || {}),
    syns: Array.isArray(raw.syns) ? raw.syns.filter((e) => e && e.id).map((e) => ({ id: String(e.id), name: String(e.name || ''), data: e.data ? newSyn(e.data) : null })) : [],
    racks: Array.isArray(raw.racks) ? raw.racks.map((r) => newRack(r)) : [],
    style: migrateStyle(deepAssign(defaultStyle(), raw.style || {})),
    outputs: (raw.outputs && raw.outputs.length ? raw.outputs : base.outputs).map((o) => newOutput(o)),
    surfaces: (raw.surfaces || []).map((s) => { const x = newSurface({ ...s, data: { balance: false, wholeLines: false, ...(s.data || {}) }, power: { flow: 'rows', start: 'bl', balance: false, wholeLines: false, ...(s.power || {}) } }); x.style = migrateStyle({ ...(s.style || {}) }); return x; }),   // saved projects keep the cabling they had (older defaults)
    slices: [],
    logos: (raw.logos || []).filter((l) => l && l.id).map((l) => ({ id: l.id, name: l.name || 'Logo', data: l.data || null })),
    gradient: newGradient(raw.gradient || {}),
    stage: { ...newStage(), ...(raw.stage || {}) },
    projectors: (raw.projectors || []).map((x) => {
      const pj = newProjector(x);
      // ≤ 1.28.0: Barco shift ranges were stored in Barco's own (half-image) convention
      if (!('shiftConv' in x) && /barco/i.test(x.brand || '')) { pj.shiftConv = 'half'; pj.shiftRangeV = pj.shiftRangeV.map((v) => v / 2); pj.shiftRangeH = pj.shiftRangeH.map((v) => v / 2); }
      return pj;
    })
  };
  delete p.logo;
  if (Array.isArray(raw.gradient && raw.gradient.stops)) p.gradient.stops = raw.gradient.stops.map((x) => ({ c: x.c, p: toNum(x.p, 0) }));
  // ≤ 1.10: one logo + logoCorner settings → library + one bottom-right slot
  if (raw.logo && !p.logos.length) p.logos.push({ id: 'logo_main', name: 'Logo', data: raw.logo });
  const oldSlot = (st) => newLogoSlot({ id: 'lgs_default', size: st.logoSize ?? 0.16, max: st.logoMax ?? 400, opacity: st.logoOpacity ?? 0.9, margin: st.logoMargin ?? 0.035 });
  if (raw.style && !raw.style.logoSlots && ('logoCorner' in raw.style || 'logoSize' in raw.style)) p.style.logoSlots = raw.style.logoCorner === false ? [] : [oldSlot(raw.style)];
  p.surfaces.forEach((x, i) => {
    const o = (raw.surfaces[i] || {}).style || {};
    if (!o.logoSlots && ['logoCorner', 'logoSize', 'logoMax', 'logoOpacity', 'logoMargin'].some((k) => k in o)) x.style.logoSlots = o.logoCorner === false ? [] : [oldSlot({ ...(raw.style || {}), ...o })];
  });
  if (!Array.isArray(p.style.logoSlots)) p.style.logoSlots = [newLogoSlot({ id: 'lgs_default' })];
  p.stage.render = newRender((raw.stage || {}).render || {});
  p.stage.crowd = newCrowd((raw.stage || {}).crowd || {});
  p.stage.video = { comp: '', compLabel: '', overlay: false, show2d: true, ...((raw.stage || {}).video || {}) };
  // contents (v1.50.159); the 1.50.157 presentation list (one file each, composition-sized) becomes one content per file
  if (!Array.isArray(p.stage.video.contents)) p.stage.video.contents = [];
  if (Array.isArray(p.stage.video.medias) && p.stage.video.medias.length && !p.stage.video.contents.length) {
    p.stage.video.contents = p.stage.video.medias.filter((m) => m && m.path).map((m) => ({ id: m.id || uid('ct'), name: m.name || '', note: m.note || '', layers: [{ id: uid('ly'), path: m.path, file: m.file || '', name: m.file || m.name || '', w: 0, h: 0, kind: /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i.test(m.file || m.path) ? 'image' : 'video' }], map: {}, autoMap: true }));
  }
  delete p.stage.video.medias;
  p.stage.video.contents = p.stage.video.contents.map((c) => ({ ...normalizeContent(c), ...(c.autoMap ? { autoMap: true } : {}) }));
  if (p.stage.video.content && !p.stage.video.contents.some((c) => c.id === p.stage.video.content)) p.stage.video.content = '';
  p.stage.models = (p.stage.models || []).map((m) => newModel3d(m));
  p.stage.people = (p.stage.people || []).map((x) => newPerson({ ...x, arms: false }));   // v1.50.233: one pose (standing)
  ensureRefPerson(p);
  p.stage.rails = (p.stage.rails || []).map((r) => newRail(r));
  p.stage.views = p.stage.views || [];
  const ids = new Set(p.surfaces.map((s) => s.id));
  const outs = new Set(p.outputs.map((o) => o.id));
  p.slices = (raw.slices || []).filter((sl) => ids.has(sl.surfaceId)).map((sl) => {
    const scr = getSurface(p, sl.surfaceId);
    const s = newSlice(scr, outs.has(sl.out) ? sl.out : p.outputs[0].id, sl);
    return s;
  });
  p.projectors.forEach((pj) => { if (pj.out && !outs.has(pj.out)) pj.out = ''; });
  if (!raw.surfaces) { p.surfaces = base.screens; p.slices = base.slices.map((s) => ({ ...s, out: p.outputs[0].id })); }
  for (const sf of p.surfaces || []) projPatternFix(sf);   // projection screens: alignment patterns, not LED cabinets
  // v1.50.251: an MX40 Pro set to fibre with 40 ports (the only fibre mode before) keeps its 40 ports mode
  { const pr = p.processor, m40 = (o) => { if (o && o.cvt && o.cvt.model === 'ref' && toInt(o.portsPerProc, 0) === 40) { const r = procRef(o.ref); if (r && r.fibre && r.fibre.ports40 === 40 && r.fibre.ports !== 40) o.cvt = { model: 'ref40' }; } };
    if (pr) { m40(pr); if (Array.isArray(pr.units)) pr.units = pr.units.map((u) => { if (!u) return u; const c = { ...u, ref: u.ref || pr.ref }; m40(c); return c.cvt === u.cvt ? u : { ...u, cvt: c.cvt }; }); } }
  // v1.50.316: older projects keep LED pixels in the composition until the user switches (their layout would move)
  // v1.50.317: real proportions in the composition, always; older projects with open cabinets are laid out again once
  const migratePx = !(raw && raw.composition && raw.composition.physPx === true) && hasNonSquarePx(p);
  p.composition.physPx = true;
  fixCompScale(p);
  if (migratePx) { pushApartComp(p); p._migratedPx = true; }
  applyOutPxMode(p);
  fixJoints(p);   // v1.50.314: continuous patterns left at an old size (pieces re-sized / duplicated before)
  pruneStyleOverrides(p);   // v1.60.0
  return p;
}

/** Simple shelf packing of slices inside an output. Returns true if everything fit. */
export function shelfPack(slices, outW, outH, gap = 0) {
  const items = slices.map((sl) => ({ sl, ...sliceDims(sl) })).sort((a, b) => b.dh - a.dh || b.dw - a.dw);
  let x = 0, y = 0, rowH = 0, ok = true;
  for (const it of items) {
    if (x + it.dw > outW && x > 0) { x = 0; y += rowH + gap; rowH = 0; }
    it.sl.x = x; it.sl.y = y;
    if (y + it.dh > outH || it.dw > outW) ok = false;
    x += it.dw + gap; rowH = Math.max(rowH, it.dh);
  }
  return ok;
}

/** Find a free spot for a w×h rect inside an output among existing rects (grid scan). */
export function findFreeSpot(rects, w, h, outW, outH, step = 64) {
  const hit = (x, y) => rects.some((r) => x < r.x + r.w && x + w > r.x && y < r.y + r.h && y + h > r.y);
  for (let y = 0; y + h <= outH; y += step) {
    for (let x = 0; x + w <= outW; x += step) {
      if (!hit(x, y)) return { x, y };
    }
  }
  return null;
}

export function formatFooter(tpl, project, output) {
  return String(tpl || '')
    .replace(/\{project\}/g, project.name || '')
    .replace(/\{output\}/g, output.name || '')
    .replace(/\{w\}/g, output.w)
    .replace(/\{h\}/g, output.h);
}

// ------------------------------------------------------------------ LED data chain
/**
 * Ordered tile chain split into ports.
 * flow: rows | cols ; pattern: serpentine | zigzag | straight ; start: tl | tr | bl | br
 * Returns { ports: [ [ {c,r}, ... ], ... ], tilePx, portPx }
 */
export function dataChain(s, processor) {
  if (processor && Array.isArray(processor.units)) processor = unitOf(processor, surfaceProc(s));   // a screen on a processor of another model
  const ti = tileInfo(s);
  const d = s.data || {};
  // v1.50.199: colour depth of the screen (8 / 10 / 12 bit) over the processor's (fewer cabinets per port in 12 bit)
  const bd = [8, 10, 12].includes(toInt(d.bitDepth, 0)) ? toInt(d.bitDepth, 0) : 0;
  const cap = portCapacity(bd ? { ...(processor || {}), bitDepth: bd } : processor || {});
  const portPx = toNum(d.portPx, 0) > 0 ? toNum(d.portPx, 0) : cap.px;
  const tilePx = Math.round(ti.tw) * Math.round(ti.th);
  // usable share of the port (« charge max visée ») and the processor's chain limit (Brompton: 50 cabinets)
  let perPort = toInt(d.perPort, 0) > 0 ? toInt(d.perPort, 0) : Math.max(1, Math.floor(portPx * portHeadroom(processor) / Math.max(1, tilePx)));
  if (cap.chain > 0) perPort = Math.min(perPort, cap.chain);
  const userChain = toInt(d.chainMax, 0) > 0 ? toInt(d.chainMax, 0) : toInt((processor || {}).chainMax, 0);   // cabinet maker's limit per data chain (surface, else project)
  if (userChain > 0) perPort = Math.min(perPort, userChain);
  { const fr = frameOf(s); if (fr) perPort = Math.max(fr.n, Math.floor(perPort / fr.n) * fr.n); }   // whole frames per port
  return { ports: d.mode === 'manual' && Array.isArray(d.manual) ? manualChain(s, d.manual) : buildChain(s, d, perPort), tilePx, portPx, perPort, manual: d.mode === 'manual' };
}

/**
 * Hand-made cabling (data ports or power circuits): lists of tiles [c, r] in cable order, as drawn in the cabling
 * editor (selection + pattern, NovaStar-style, or click by click). Tiles outside the grid, virtual tiles and repeats
 * (a tile in two chains: the first wins) are dropped. Returns [[{c, r}, …], …] like buildChain.
 */
export function manualChain(s, manual) {
  const ti = tileInfo(s);
  const virt = new Set(s.virtual || []), seen = new Set();
  const out = [], src = [];
  (manual || []).forEach((chain, ci) => {
    const port = [];
    for (const q of chain || []) {
      const c = Math.round(Array.isArray(q) ? q[0] : q.c), r = Math.round(Array.isArray(q) ? q[1] : q.r);
      const k = c + ',' + r;
      if (!(c >= 0 && r >= 0 && c < ti.cols && r < ti.rows) || virt.has(k) || seen.has(k)) continue;
      seen.add(k); port.push({ c, r });
    }
    if (port.length) { out.push(port); src.push(ci); }
  });
  out.src = src;   // original index (in the stored list) of every kept chain
  return out;
}
/** Tiles of a surface not in any chain of a hand-made cabling (to show / warn). */
export function manualMissing(s, chains) {
  const ti = tileInfo(s), virt = new Set(s.virtual || []), used = new Set();
  for (const ch of chains) for (const q of ch) used.add(q.c + ',' + q.r);
  const out = [];
  for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) { const k = c + ',' + r; if (!virt.has(k) && !used.has(k)) out.push({ c, r }); }
  return out;
}
/**
 * Ports / circuits shared by several screens (hand-made cabling across a multi-selection or a group, e.g. the two halves
 * of a ring): every screen keeps its own pieces of cable (manual lists) and `manualCont[i] = { sid, i }` says that piece i
 * continues piece i of screen sid (same physical port / circuit). One port is counted, numbered and loaded once.
 * chainLinks(p, s, kind) → for every chain of s (dataChain / powerChain order): { sid, k } of the piece it continues, or null.
 */
const kindObj = (s, kind) => (kind === 'data' ? s.data : s.power) || {};
const kindChains = (p, s, kind) => (kind === 'data' ? dataChain(s, p.processor).ports : powerChain(s, p.power, p.cabling).circuits);
export function chainLinks(p, s, kind) {
  const o = kindObj(s, kind);
  if (!s || s.kind === 'proj' || o.mode !== 'manual' || !Array.isArray(o.manualCont) || !o.manualCont.some(Boolean)) return kindChains(p, s, kind).map(() => null);
  const src = manualChain(s, o.manual).src;
  return src.map((ci) => {
    const c = o.manualCont[ci];
    if (!c || !c.sid || c.sid === s.id) return null;
    const ps = getSurface(p, c.sid);
    if (!ps || ps.kind === 'proj' || kindObj(ps, kind).mode !== 'manual') return null;
    const pk = manualChain(ps, kindObj(ps, kind).manual).src.indexOf(c.i);
    return pk < 0 ? null : { sid: c.sid, k: pk };
  });
}
/** Every shared cable of the project: { [kind]: Map('sid:k' → { root: {sid, k}, index: tiles before this piece, total, next }) }.
 *  Cached per project object and invalidated when the cabling of a screen changes. */
const _linkCache = new WeakMap();
export function chainGraph(p, kind) {
  const sig = p.surfaces.map((s) => { const o = kindObj(s, kind); return s.id + (o.mode === 'manual' ? JSON.stringify([o.manual, o.manualCont]) : '') + (s.cols || '') + 'x' + (s.rows || '') + s.w + 'x' + s.h; }).join('|');
  let c = _linkCache.get(p); if (!c) { c = {}; _linkCache.set(p, c); }
  if (c[kind] && c[kind].sig === sig) return c[kind].map;
  const map = new Map(), parent = new Map(), kids = new Map(), len = new Map();
  for (const s of p.surfaces) {
    if (s.kind === 'proj') continue;
    const ch = kindChains(p, s, kind), ln = chainLinks(p, s, kind);
    ch.forEach((x, k) => { len.set(s.id + ':' + k, x.length); if (ln[k]) { const pk = ln[k].sid + ':' + ln[k].k; if (!kids.has(pk)) { parent.set(s.id + ':' + k, pk); kids.set(pk, s.id + ':' + k); } } });
  }
  for (const key of len.keys()) {
    if (parent.has(key)) continue;   // roots only, then walk down
    let cur = key, index = 0; const seen = new Set(), pieces = [];
    while (cur && !seen.has(cur)) { seen.add(cur); pieces.push([cur, index]); index += len.get(cur) || 0; cur = kids.get(cur); }
    const [rs, rk] = key.split(':');
    pieces.forEach(([pk, idx], j) => map.set(pk, { root: { sid: rs, k: +rk }, index: idx, total: index, next: j < pieces.length - 1 ? pieces[j + 1][0] : null, prev: j ? pieces[j - 1][0] : null }));
  }
  // pieces caught in a loop (A → B → A): treated as their own root
  for (const key of len.keys()) if (!map.has(key)) { const [rs, rk] = key.split(':'); map.set(key, { root: { sid: rs, k: +rk }, index: 0, total: len.get(key) || 0, next: null, prev: null }); }
  c[kind] = { sig, map };
  return map;
}
/** For every chain of s: { root, index, total, next, prev, own } (own = the chain starts here: it gets its own port / circuit number). */
export function chainInfo(p, s, kind) {
  const g = chainGraph(p, kind);
  return kindChains(p, s, kind).map((x, k) => { const e = g.get(s.id + ':' + k) || { root: { sid: s.id, k }, index: 0, total: x.length, next: null, prev: null }; return { ...e, own: e.root.sid === s.id && e.root.k === k && !e.prev }; });
}
/** Number of ports / circuits that start on s (pieces continuing another screen's cable are not counted). */
export function ownChainCount(p, s, kind) {
  if (s.kind === 'proj') return 0;
  const o = kindObj(s, kind);
  if (o.mode !== 'manual' || !Array.isArray(o.manualCont) || !o.manualCont.some(Boolean)) return kindChains(p, s, kind).length;
  return chainInfo(p, s, kind).filter((x) => x.own).length;
}
/** Index of chain k among the chains that start on s. */
function ownIndex(p, s, kind, k) { return chainInfo(p, s, kind).slice(0, k).filter((x) => x.own).length; }
/**
 * Order of a set of tiles for a NovaStar-style pattern: start corner (tl | tr | bl | br), flow rows | cols,
 * pattern serpentine (back and forth) | zigzag (every line from the same side).
 */
export function patternOrder(tiles, start = 'tl', flow = 'rows', pattern = 'serpentine') {
  const list = tiles.map((q) => (Array.isArray(q) ? { c: q[0], r: q[1] } : { c: q.c, r: q.r }));
  const byRows = flow !== 'cols';
  const fromRight = start === 'tr' || start === 'br', fromBottom = start === 'bl' || start === 'br';
  const lineKey = (q) => (byRows ? q.r : q.c), posKey = (q) => (byRows ? q.c : q.r);
  const lines = [...new Set(list.map(lineKey))].sort((a, b) => a - b);
  if (byRows ? fromBottom : fromRight) lines.reverse();
  const out = [];
  lines.forEach((ln, i) => {
    let fwd = byRows ? !fromRight : !fromBottom;
    if (pattern === 'serpentine' && i % 2 === 1) fwd = !fwd;
    const row = list.filter((q) => lineKey(q) === ln).sort((a, b) => (fwd ? posKey(a) - posKey(b) : posKey(b) - posKey(a)));
    out.push(...row);
  });
  return out;
}

/** Power circuits: cabinets per circuit = perCircuit, or floor(V*A / Wmax). */
/**
 * Power circuits. Cabinets per circuit = perCircuit (surface), else the smallest of:
 *   watts   — V × A × derate ÷ W per cabinet (basis 'max' or 'avg')
 *   leakage — half of the RCD rating ÷ leakage per cabinet (a 30 mA RCD may trip from 15 mA; ~2–3 mA per cabinet)
 *   chain   — cabinets per powerCON chain (maker's limit)
 * followData: the circuits take the data path (flow / pattern / start of the data cabling).
 */
export function powerChain(s, power, method = null) {
  const pw = s.power || {};
  power = power || {};
  let per = toInt(pw.perCircuit, 0);
  const limits = powerLimits(s, power);
  if (per <= 0) per = limits.per;
  { const fr = frameOf(s); if (fr && per > 0) per = Math.max(fr.n, Math.floor(per / fr.n) * fr.n); }   // whole frames per circuit
  // hand-made circuits stand even when the capacity is unknown (no power data for the cabinet)
  if (pw.mode === 'manual' && Array.isArray(pw.manual) && per <= 0) return { circuits: manualChain(s, pw.manual), per: 0, limits, path: pw, manual: true };
  if (per <= 0) return { circuits: [], per: 0, limits };
  // the power path follows the data path only while the surface keeps the project's power path; a surface with its own
  // power settings (sens / motif / départ / équilibrage / lignes entières) is laid out exactly as set
  const path = method && method.followData && s.data && powerFollowsMethod(method, s)
    ? { ...pw, flow: s.data.flow, pattern: s.data.pattern === 'straight' ? 'serpentine' : s.data.pattern, start: s.data.start, balance: !!s.data.balance, wholeLines: !!s.data.wholeLines }
    : pw;
  if (pw.mode === 'manual' && Array.isArray(pw.manual)) return { circuits: manualChain(s, pw.manual), per, limits, path: pw, manual: true };
  const rp = resolvePowerFlow(s, path, per);
  return { circuits: buildChain(s, rp, Math.max(1, per)), per, limits, path: rp, auto: path.flow === 'auto' };
}
/**
 * Power path 'auto': by columns (each column cut in even parts: 16 cabinets high on 10 per circuit → 8 + 8; short
 * columns packed whole, two by two…) unless a column is under half a circuit (4 high on 10) — then by rows. Balanced,
 * whole lines, from the chosen corner; every circuit starts on the feed side when it holds one line or less.
 */
export function resolvePowerFlow(s, path, per) {
  if (!path || path.flow !== 'auto') return path;
  const ti = tileInfo(s);
  const flow = per > 0 && ti.rows < per / 2 ? 'rows' : 'cols';
  // a circuit holding at most one line (or part of one) starts every line from the feed side (zigzag: each circuit
  // starts at the top for columns); circuits packing several short lines snake through them (serpentine)
  const lineLen = flow === 'cols' ? ti.rows : ti.cols;
  const pattern = per > 0 && lineLen * 2 > per ? 'zigzag' : 'serpentine';
  return { ...path, flow, pattern, balance: true, wholeLines: true };
}
/** Does a surface keep the project's power path (no own sens / motif / départ / équilibrage / lignes entières / dalles par circuit)? */
export function powerFollowsMethod(method, s) {
  const md = methodSurfaceData(method || newCablingMethod()).power, x = s.power || {};
  return x.mode !== 'manual' && x.flow === md.flow && x.pattern === md.pattern && x.start === md.start && !!x.balance === md.balance && !!x.wholeLines === md.wholeLines && !(toInt(x.perCircuit, 0) > 0);
}
/** Cabinets per circuit allowed by each rule: { watts, leak, chain, per, by }. 0 = no limit from that rule. */
export function powerLimits(s, power) {
  const pw = s.power || {};
  const w = toNum(power.basis === 'avg' ? (pw.wattsAvg || pw.wattsMax) : pw.wattsMax, 0);
  const derate = Math.min(1, Math.max(0.5, toNum(power.derate, 100) / 100));
  // the cabinet-to-cabinet link (powerCON TRUE1: 16 A EU / 20 A US) caps a chain even on a bigger circuit
  const amps = toNum(power.linkAmps, 0) > 0 ? Math.min(toNum(power.amps, 16), toNum(power.linkAmps, 0)) : toNum(power.amps, 16);
  const watts = w > 0 ? Math.floor(toNum(power.voltage, 230) * amps * derate / w) : 0;
  const leakMa = toNum(pw.leakMa, 0) > 0 ? toNum(pw.leakMa, 0) : toNum(power.leakMa, 0);          // cabinet data sheet (surface), else project
  const leak = leakMa > 0 ? Math.floor((toNum(power.rcdMa, 30) / 2) / leakMa) : 0;
  const chain = toInt(pw.chainMax, 0) > 0 ? toInt(pw.chainMax, 0) : toInt(power.chainMax, 0);
  const cand = [['watts', watts], ['leak', leak], ['chain', chain]].filter(([, v]) => v > 0);
  if (!cand.length) return { watts, leak, chain, per: 0, by: '' };
  const best = cand.reduce((a, b) => (b[1] < a[1] ? b : a));
  return { watts, leak, chain, per: Math.max(1, best[1]), by: best[0] === 'watts' && toNum(power.linkAmps, 0) > 0 && toNum(power.linkAmps, 0) < toNum(power.amps, 16) ? 'link' : best[0] };
}
/**
 * Main supply (« alimentation générale »): rating per phase and number of phases. a = 0: not set.
 * Multicores (« multis ») of the hire company: a circuit = one way of the multi (its rating caps the circuit).
 * Harting: 6 pins = 3 circuits, 10 = 5, 16 = 6 or 8 (depends on the wiring), 24 = 12; Socapex 19 points = 6 circuits.
 */
export const MAINS = [
  { id: 'm400', a: 400, ph: 3, conn: 'Powerlock / Camlock' }, { id: 'm250', a: 250, ph: 3, conn: 'Powerlock / Camlock' }, { id: 'm125', a: 125, ph: 3, conn: 'P17 125 A' },
  { id: 'm63', a: 63, ph: 3, conn: 'P17 63 A' }, { id: 'm32', a: 32, ph: 3, conn: 'P17 32 A' }, { id: 'm16', a: 16, ph: 3, conn: 'P17 16 A' },
  { id: 'm32m', a: 32, ph: 1, conn: 'P17 32 A mono' }, { id: 'm16m', a: 16, ph: 1, conn: 'P17 16 A / Schuko' }
];
export const MULTIS = {
  direct:    { label: 'Direct (sans multi)', circuits: 0, amps: 0 },
  harting6:  { label: 'Harting 6 broches', circuits: 3, amps: 16 },
  harting10: { label: 'Harting 10 broches', circuits: 5, amps: 16 },
  harting16_6: { label: 'Harting 16 broches — 6 circuits', circuits: 6, amps: 16 },
  harting16_8: { label: 'Harting 16 broches — 8 circuits', circuits: 8, amps: 16 },
  harting24: { label: 'Harting 24 broches', circuits: 12, amps: 16 },
  soca16:    { label: 'Socapex 19 points (EU)', circuits: 6, amps: 16 },
  soca20:    { label: 'Socapex 19 points (USA)', circuits: 6, amps: 20 },
  custom:    { label: 'Autre multi', circuits: 0, amps: 0 }
};
/** Multi in use: { id, label, circuits, amps } (custom = the typed values); null for direct circuits. */
export function multiOf(power) {
  const id = (power && power.multi) || 'direct';
  if (id === 'direct' || !MULTIS[id]) return null;
  if (id === 'custom') return { id, label: MULTIS.custom.label, circuits: Math.max(1, toInt(power.multiCircuits, 6)), amps: Math.max(1, toNum(power.multiAmps, 16)) };
  return { id, ...MULTIS[id] };
}
/**
 * Power distribution boards (« distris ») of a project: each one has its own supply (A per phase, mono / tri) and its own
 * outputs (n connectors of a type: Socapex = 6 circuits of 16 A, P17 32 A mono = 1 circuit…). A project can mix them
 * (1 × 63 A tri with 4 Socapex + 2 × 32 A mono with 6 P17 16 A). The circuits take the ways in order: distri by distri,
 * connector by connector; on a three-phase distri the ways go L1, L2, L3 in turn. No distri = the single multi setting.
 */
export const OUTLETS = {
  soca16: { label: 'Socapex 19 pts (EU)', short: 'Soca', circuits: 6, amps: 16 },
  soca20: { label: 'Socapex 19 pts (USA)', short: 'Soca', circuits: 6, amps: 20 },
  harting6: { label: 'Harting 6 broches', short: 'Hart6', circuits: 3, amps: 16 },
  harting10: { label: 'Harting 10 broches', short: 'Hart10', circuits: 5, amps: 16 },
  harting16_6: { label: 'Harting 16 broches (6 circuits)', short: 'Hart16', circuits: 6, amps: 16 },
  harting16_8: { label: 'Harting 16 broches (8 circuits)', short: 'Hart16', circuits: 8, amps: 16 },
  harting24: { label: 'Harting 24 broches', short: 'Hart24', circuits: 12, amps: 16 },
  p17_16_3: { label: 'P17 16 A tri', short: 'P17-16T', circuits: 3, amps: 16 },
  p17_32_3: { label: 'P17 32 A tri', short: 'P17-32T', circuits: 3, amps: 32 },
  p17_16_1: { label: 'P17 16 A mono', short: 'P17-16', circuits: 1, amps: 16 },
  p17_32_1: { label: 'P17 32 A mono', short: 'P17-32', circuits: 1, amps: 32 },
  schuko16: { label: 'Schuko / PowerCON 16 A', short: 'PC16', circuits: 1, amps: 16 },
  custom: { label: 'Autre sortie', short: 'Out', circuits: 0, amps: 0 }
};
export const DISTRO_SIZES = [16, 32, 63, 125, 250, 400];
export function newDistro(props = {}) {
  return { id: uid('dst'), name: 'DISTRI', a: 63, ph: 3, outs: [{ type: 'soca16', n: 2 }], ...props };
}
/** Outputs of a distri, resolved: [{ type, label, short, n, circuits, amps }] (empty / invalid rows dropped). */
export function distroOuts(d) {
  return (d && Array.isArray(d.outs) ? d.outs : []).map((o) => {
    const T = OUTLETS[o.type] || OUTLETS.custom;
    const circuits = o.type === 'custom' || !OUTLETS[o.type] ? Math.max(0, toInt(o.circuits, 1)) : T.circuits;
    const amps = o.type === 'custom' || !OUTLETS[o.type] ? Math.max(0, toNum(o.amps, 16)) : T.amps;
    return { type: o.type, label: o.type === 'custom' && o.label ? o.label : T.label, short: o.type === 'custom' && o.label ? o.label : T.short, n: Math.max(0, toInt(o.n, 0)), circuits, amps };
  }).filter((o) => o.n > 0 && o.circuits > 0);
}
export const hasDistros = (power) => !!(power && Array.isArray(power.distros) && power.distros.length);
let _waysKey = '', _ways = [];
/** Every way (one circuit) of the distris, in the order the circuits take them. */
export function distroWays(power) {
  if (!hasDistros(power)) return [];
  const key = JSON.stringify(power.distros);
  if (key === _waysKey) return _ways;
  const out = [];
  power.distros.forEach((d, di) => {
    const tri = toInt(d.ph, 3) >= 3;
    let inD = 0;
    distroOuts(d).forEach((o, oi) => {
      for (let c = 1; c <= o.n; c++) for (let w = 1; w <= o.circuits; w++) {
        inD++;
        out.push({ di, did: d.id || '', name: d.name || 'DISTRI ' + (di + 1), oi, label: o.label, short: o.short, conn: c, way: w, k: inD, amps: o.amps, phase: tri ? ((inD - 1) % 3) + 1 : 0, key: (d.id || 'd' + di) + ':' + inD });
      }
    });
  });
  _waysKey = key; _ways = out;
  return out;
}
/** Where circuit g (1-based global number) is plugged: way of a distri, or null (not enough outputs / no distri). */
export function circuitWay(power, g, p = null) {
  if (p && hasDistros(power)) return distroAlloc(p).byCircuit.get(g) || null;
  const w = distroWays(power); return w.length ? w[g - 1] || null : null;
}
/**
 * Circuits → ways of the distris, for a project:
 *  - a screen given to a distri (s.power.distro = distri id) puts its circuits on that distri first (overflow: next free way
 *    elsewhere, flagged);
 *  - the other circuits: in order (power.distroMode 'order': distri by distri, moving on when a distri would go over its rating) or balanced ('balance': whole screens,
 *    heaviest first, on the distri that ends up the least loaded among those with enough free ways).
 * Returns { byCircuit: Map(n → way), screen: Map(sid → [distri index…]), overflow: [n…] }. Cached on the inputs.
 */
let _allocKey = '', _alloc = null;
export function distroAlloc(p) {
  const pw = p.power || {};
  const empty = { byCircuit: new Map(), screen: new Map(), overflow: [] };
  if (!hasDistros(pw)) return empty;
  const key = JSON.stringify([pw.distros, pw.distroMode, pw.circuitPins, pw.voltage, pw.basis, pw.amps, pw.derate, pw.linkAmps, pw.leakMa, pw.rcdMa, pw.chainMax, pw.autoNumber, pw.phases,
    p.surfaces.map((s) => [s.id, s.kind, s.w, s.h, s.tile, s.virtual, s.power, s.data && s.data.mode, s.cols, s.rows]), p.cabling]);
  if (key === _allocKey && _alloc) return _alloc;
  const ways = distroWays(pw);
  const byD = pw.distros.map(() => []);
  ways.forEach((w) => byD[w.di].push(w));
  const free = byD.map((l) => l.slice());                 // free ways per distri, in order
  const V = Math.max(1, toNum(pw.voltage, 230));
  const loadW = byD.map(() => [0, 0, 0]);
  const res = { byCircuit: new Map(), screen: new Map(), overflow: [], pinned: new Map(), badPins: [] };
  const done = new Set();                                  // v1.60.1: circuits already on a way (pinned by hand)
  const take = (di, c) => { if (done.has(c.n)) return true; const w = free[di].shift(); if (!w) return false; done.add(c.n); res.byCircuit.set(c.n, w); loadW[di][w.phase ? w.phase - 1 : 0] += c.W; const l = res.screen.get(c.sid) || []; if (!l.includes(di)) l.push(di); res.screen.set(c.sid, l); return true; };
  const anyFree = (c) => { for (let di = 0; di < free.length; di++) if (take(di, c)) return true; return false; };
  // circuits of every screen (own ones, whole shared cable counted where it starts)
  const screens = [];
  for (const s of p.surfaces) {
    if (s.kind === 'proj') continue;
    const w = toNum(pw.basis === 'avg' ? (s.power.wattsAvg || s.power.wattsMax) : s.power.wattsMax, 0);
    const ch = powerChain(s, pw, p.cabling).circuits, nums = circuitNumbers(p, s);
    const list = ch.map((c, k) => ({ n: (nums[k] || {}).n, k, sid: s.id, W: ((nums[k] && nums[k].total) || tileUnits(s, c)) * w, cont: nums[k] && nums[k].cont })).filter((c) => c.n && !c.cont).sort((a, b) => a.n - b.n);
    if (list.length) screens.push({ s, list, W: list.reduce((a, c) => a + c.W, 0), pin: pw.distros.findIndex((d) => d.id && d.id === s.power.distro) });
  }
  // 0. v1.60.1: circuits given to an exact way by hand (power.circuitPins: 'sid#k' → way key 'distriId:k'); a pin that no
  //    longer fits (way gone, already taken) is reported, not dropped, and the circuit goes on automatically
  const pinsH = pw.circuitPins && typeof pw.circuitPins === 'object' ? pw.circuitPins : {};
  for (const sc of screens) for (const c of sc.list) {
    const pk = pinsH[c.sid + '#' + c.k]; if (!pk) continue;
    const di = ways.findIndex((w) => w.key === pk) >= 0 ? ways.find((w) => w.key === pk).di : -1;
    const ix = di >= 0 ? free[di].findIndex((w) => w.key === pk) : -1;
    if (ix < 0) { res.badPins.push({ sid: c.sid, k: c.k, n: c.n, key: pk }); continue; }
    const [w] = free[di].splice(ix, 1); done.add(c.n); res.byCircuit.set(c.n, w); res.pinned.set(c.n, w);
    loadW[di][w.phase ? w.phase - 1 : 0] += c.W; const l = res.screen.get(c.sid) || []; if (!l.includes(di)) l.push(di); res.screen.set(c.sid, l);
  }
  // 1. screens given to a distri
  for (const sc of screens) if (sc.pin >= 0) for (const c of sc.list) if (!take(sc.pin, c)) { if (anyFree(c)) res.overflow.push(c.n); }
  // 2. the others
  const auto = screens.filter((sc) => sc.pin < 0);
  if (pw.distroMode === 'balance') {
    const rating = pw.distros.map((d) => Math.max(1, toNum(d.a, 1)));
    const tri = pw.distros.map((d) => toInt(d.ph, 3) >= 3);
    const worstA = (di, extraW) => { const ph = loadW[di].slice(); if (tri[di]) { const per = extraW / 3; return Math.max(...ph.map((x) => x + per)) / V; } return (ph[0] + ph[1] + ph[2] + extraW) / V; };
    for (const sc of auto.slice().sort((a, b) => b.W - a.W)) {
      let best = -1, bestLoad = Infinity;
      for (let di = 0; di < free.length; di++) { if (free[di].length < sc.list.length) continue; const l = worstA(di, sc.W) / rating[di]; if (l < bestLoad) { bestLoad = l; best = di; } }
      for (const c of sc.list) { if (best >= 0 && take(best, c)) continue; anyFree(c); }
    }
  } else {
    // in order, but a distri that would go over its rating hands over to the next one with room (if any)
    const rating = pw.distros.map((d) => Math.max(1, toNum(d.a, 1)));
    const tri = pw.distros.map((d) => toInt(d.ph, 3) >= 3);
    const fits = (di, c) => { const w = free[di][0]; if (!w) return false; const ph = loadW[di].slice(); if (tri[di]) ph[w.phase ? w.phase - 1 : 0] += c.W; else ph[0] += c.W; const a = tri[di] ? Math.max(...ph) / V : (ph[0] + ph[1] + ph[2]) / V; return a <= rating[di]; };
    for (const c of auto.flatMap((sc) => sc.list).sort((a, b) => a.n - b.n)) {
      let done = false;
      for (let di = 0; di < free.length && !done; di++) if (fits(di, c)) done = take(di, c);
      if (!done) anyFree(c);
    }
  }
  _allocKey = key; _alloc = res;
  return res;
}

/** Standard supply ratings (A per phase) and the smallest that carries a load with 20 % headroom. */
export const SUPPLY_SIZES = [16, 32, 63, 125, 250, 400];
export function supplyAdvice(ampsPerPhase) {
  const need = ampsPerPhase / 0.8;
  return { need, size: SUPPLY_SIZES.find((x) => x >= need) || null };
}
/** Power figures of a project: total W (basis), A per phase, circuits per phase, recommended supply, surfaces without W. */
export function powerSummary(p) {
  const pw = p.power || {};
  const V = Math.max(1, toNum(pw.voltage, 230));
  const cs = circuitStarts(p);
  const dist = hasDistros(pw);
  const tri = toInt(pw.phases, 1) >= 3 || (dist && pw.distros.some((d) => toInt(d.ph, 3) >= 3));
  const res = { W: 0, Wmax: 0, Wavg: 0, circuits: 0, perPhase: [0, 0, 0], circuitsPhase: [0, 0, 0], noWatts: [], limits: {}, tri, unplugged: [],
    distros: dist ? pw.distros.map((d, di) => { const outs = distroOuts(d); return { di, name: d.name || 'DISTRI ' + (di + 1), a: toNum(d.a, 0), ph: toInt(d.ph, 3) >= 3 ? 3 : 1, tri: toInt(d.ph, 3) >= 3, outs, ways: outs.reduce((a, o) => a + o.n * o.circuits, 0), used: 0, W: 0, perPhase: [0, 0, 0], under: 0, conns: new Map(), screens: [], id: d.id }; }) : null };
  for (const s of p.surfaces) {
    if (s.kind === 'proj') continue;
    const n = Math.max(0, screenUnits(s));
    const wm = toNum(s.power.wattsMax, 0), wa = toNum(s.power.wattsAvg, 0) || wm;
    if (!(wm > 0)) { res.noWatts.push(s); continue; }
    res.Wmax += n * wm; res.Wavg += n * wa;
    const w = pw.basis === 'avg' ? wa : wm;
    const ch = powerChain(s, pw, p.cabling);
    res.circuits += ownChainCount(p, s, 'power');
    if (ch.limits && ch.limits.by) res.limits[ch.limits.by] = (res.limits[ch.limits.by] || 0) + 1;
    const nums = circuitNumbers(p, s);
    ch.circuits.forEach((c, k) => {
      const nb = nums[k] || { n: cs[s.id] + k };
      let ph = tri ? (nb.n - 1) % 3 : 0;
      if (dist) {   // distris: the phase of the way the circuit is plugged into
        const wy = circuitWay(pw, nb.n, p);
        ph = wy && wy.phase ? wy.phase - 1 : 0;
        if (!nb.cont) { const tiles = nb.total || c.length; if (wy) { const D = res.distros[wy.di]; D.used++; D.W += tiles * w; D.perPhase[wy.phase ? wy.phase - 1 : 0] += tiles * w; if (wy.amps && wy.amps < toNum(pw.amps, 16)) D.under++; const ck = wy.oi + ':' + wy.conn; if (!D.conns.has(ck)) D.conns.set(ck, { short: wy.short, conn: wy.conn, oi: wy.oi, ns: [] }); D.conns.get(ck).ns.push(nb.n); } else res.unplugged.push(nb.n); }
      }
      res.perPhase[ph] += tileUnits(s, c) * w; if (!nb.cont) res.circuitsPhase[ph]++;
    });
  }
  if (dist) { const al = distroAlloc(p); res.overflow = al.overflow; for (const s of p.surfaces) { const l = al.screen.get(s.id); if (l) for (const di of l) if (res.distros[di]) res.distros[di].screens.push(s.name); } }
  if (dist) for (const D of res.distros) {
    D.ampsPhase = D.perPhase.map((x) => x / V);
    D.worst = D.tri ? Math.max(...D.ampsPhase) : D.ampsPhase.reduce((a, b) => a + b, 0);
    D.load = D.a > 0 ? D.worst / D.a : 0; D.over = D.load > 1; D.ok = D.load <= 0.8;
    // outputs in their order, circuits as ranges (C1–C6, C9)
    D.conns = [...D.conns.values()].sort((a, b) => a.oi - b.oi || a.conn - b.conn).map((c) => {
      const ns = c.ns.slice().sort((a, b) => a - b), parts = [];
      for (let i = 0; i < ns.length; i++) { let j = i; while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++; parts.push(j > i ? `C${ns[i]}–C${ns[j]}` : `C${ns[i]}`); i = j; }
      return { ...c, from: ns[0], to: ns[ns.length - 1], txt: parts.join(', ') };
    });
  }
  res.W = pw.basis === 'avg' ? res.Wavg : res.Wmax;
  res.ampsPhase = res.perPhase.map((w) => w / V);
  const worst = tri ? Math.max(...res.ampsPhase) : res.ampsPhase[0];
  res.advice = supplyAdvice(worst);
  res.imbalance = tri && worst > 0 ? (worst - Math.min(...res.ampsPhase)) / worst : 0;
  // main supply check: load of the worst phase against the rating (80 % = comfortable)
  const mainsA = toNum(pw.mainsA, 0);
  res.mains = mainsA > 0 && !dist ? { a: mainsA, load: worst / mainsA, ok: worst <= mainsA * 0.8, over: worst > mainsA, feeds: Math.ceil(worst / (mainsA * 0.8)) || 1 } : null;
  // multicores needed (a multi carries `circuits` circuits; on three phase they are spread over the phases)
  const mu = dist ? null : multiOf(pw);
  res.multi = mu ? { ...mu, count: Math.ceil(res.circuits / mu.circuits) } : null;
  return res;
}
/** v1.50.251: multicore of a circuit next to its line number: « S2.3 » = Socapex 2, way 3 (one multi setting), « Soca2.3 »
 *  with distribution boards (connector of its board); '' for direct circuits or circuits numbered per screen. */
export function circuitMultiTag(p, n) {
  const pw = (p && p.power) || {};
  if (hasDistros(pw)) { const w = circuitWay(pw, n, p); return w && w.short && w.conn ? `${w.short}${w.conn}.${w.way}` : ''; }
  if (pw.autoNumber === false) return '';
  const mu = multiOf(pw); if (!mu) return '';
  const pre = /^soca/.test(mu.id) ? 'S' : /^harting/.test(mu.id) ? 'H' : 'M';
  return `${pre}${Math.ceil(n / mu.circuits)}.${((n - 1) % mu.circuits) + 1}`;
}
/** Phase of a circuit (1-based global circuit number) on a three-phase supply: L1, L2, L3 in turn; '' on single phase. */
export function circuitPhase(power, g, p = null) {
  if (hasDistros(power)) { const w = circuitWay(power, g, p); return w && w.phase ? 'L' + w.phase : ''; }
  return toInt(power && power.phases, 1) >= 3 ? 'L' + (((g - 1) % 3) + 1) : '';
}

/** Tiles of every cabling line, in chain order (virtual tiles removed; empty lines kept so serpentine stays aligned). */
/** v1.50.202 — pre-cabled frame of a screen: { c, r, n } cabinets per frame (across × down), or null. The screen's
 *  cabinets are the small ones (50 × 50); the frame (50 × 100) is the unit of data and power cabling. */
export function frameOf(s) {
  const f = s && s.panel && s.panel.frame;
  if (!f || !(f.c >= 1) || !(f.r >= 1) || f.c * f.r < 2 || !s.tile || s.tile.mode !== 'px') return null;
  // the cabinet size was changed by hand: the frame no longer matches -> plain cabinets
  const pn = s.panel; if (pn.pxW && pn.pxH && (Math.round(s.tile.tw) * f.c !== Math.round(pn.pxW) || Math.round(s.tile.th) * f.r !== Math.round(pn.pxH))) return null;
  return { c: f.c, r: f.r, n: f.c * f.r };
}
/** Tiles of the frame holding tile (c, r): [{ c, r }] inside the screen, virtual ones left out. */
/** Size step of a screen in pixels: one cabinet, or one frame for pre-cabled frames. */
export function sizeStep(s) { const f = frameOf(s), tw = Math.max(1, Math.round((s.tile || {}).tw || 1)), th = Math.max(1, Math.round((s.tile || {}).th || 1)); return { sx: tw * (f ? f.c : 1), sy: th * (f ? f.r : 1) }; }
export function frameTiles(s, c, r) {
  const f = frameOf(s); if (!f) return [{ c, r }];
  const ti = tileInfo(s), virt = new Set(s.virtual || []), c0 = Math.floor(c / f.c) * f.c, r0 = Math.floor(r / f.r) * f.r, out = [];
  for (let y = r0; y < r0 + f.r; y++) for (let x = c0; x < c0 + f.c; x++) if (x < ti.cols && y < ti.rows && !virt.has(x + ',' + y)) out.push({ c: x, r: y });
  return out;
}
/** Lines of frames for the cabling: same walk as chainLines on the grid of frames; each frame = its tiles, taken in
 *  the direction of the cable (rows flow: along the line, rows in the order of the start corner; cols flow: the same
 *  turned), so that a frame is never split. */
function frameLines(s, d, f) {
  const ti = tileInfo(s), virt = new Set(s.virtual || []);
  const FC = Math.ceil(ti.cols / f.c), FR = Math.ceil(ti.rows / f.r);
  const start = d.start || 'tl', fromRight = start === 'tr' || start === 'br', fromBottom = start === 'bl' || start === 'br';
  const byRows = (d.flow || 'rows') === 'rows', nLines = byRows ? FR : FC, len = byRows ? FC : FR, out = [];
  for (let li = 0; li < nLines; li++) {
    const line = byRows ? (fromBottom ? FR - 1 - li : li) : (fromRight ? FC - 1 - li : li);
    let forward = byRows ? !fromRight : !fromBottom;
    if (d.pattern === 'serpentine' && li % 2 === 1) forward = !forward;
    const frames = [];
    for (let k = 0; k < len; k++) {
      const q = forward ? k : len - 1 - k, C = byRows ? q : line, R = byRows ? line : q;
      const xs = [], ys = [];
      for (let i = 0; i < f.c; i++) xs.push(C * f.c + i);
      for (let j = 0; j < f.r; j++) ys.push(R * f.r + j);
      // inside the frame: rows flow -> rows in the start-corner order, columns along the line; cols flow -> turned
      const ordX = byRows ? (forward ? xs : xs.slice().reverse()) : (fromRight ? xs.slice().reverse() : xs);
      const ordY = byRows ? (fromBottom ? ys.slice().reverse() : ys) : (forward ? ys : ys.slice().reverse());
      const tiles = [];
      if (byRows) { for (const y of ordY) for (const x of ordX) tiles.push({ c: x, r: y }); }
      else { for (const x of ordX) for (const y of ordY) tiles.push({ c: x, r: y }); }
      const inside = tiles.filter((t) => t.c < ti.cols && t.r < ti.rows && !virt.has(t.c + ',' + t.r));
      if (inside.length) frames.push(inside);
    }
    out.push(frames);
  }
  return out;
}
function chainLines(s, d) {
  const fr = frameOf(s);
  if (fr) return frameLines(s, d, fr).map((l) => l.flat());
  const ti = tileInfo(s);
  const virt = new Set(s.virtual || []);
  const start = d.start || 'tl';
  const fromRight = start === 'tr' || start === 'br';
  const fromBottom = start === 'bl' || start === 'br';
  const byRows = (d.flow || 'rows') === 'rows';
  const nLines = byRows ? ti.rows : ti.cols;
  const len = byRows ? ti.cols : ti.rows;
  const out = [];
  for (let li = 0; li < nLines; li++) {
    const line = byRows ? (fromBottom ? ti.rows - 1 - li : li) : (fromRight ? ti.cols - 1 - li : li);
    let forward = byRows ? !fromRight : !fromBottom;
    if (d.pattern === 'serpentine' && li % 2 === 1) forward = !forward;
    const tiles = [];
    for (let k = 0; k < len; k++) {
      const q = forward ? k : len - 1 - k;
      const c = byRows ? q : line, r = byRows ? line : q;
      if (!virt.has(c + ',' + r)) tiles.push({ c, r });
    }
    out.push(tiles);
  }
  return out;
}
/** n parts of an array, sizes as equal as possible (larger first). */
function evenParts(arr, n) {
  const out = [], base = Math.floor(arr.length / n), extra = arr.length % n;
  let i = 0;
  for (let k = 0; k < n; k++) { const m = base + (k < extra ? 1 : 0); out.push(arr.slice(i, i + m)); i += m; }
  return out.filter((x) => x.length);
}
/** Contiguous groups of units (each an array of tiles), each ≤ cap tiles, fewest groups; balance = same count of groups
 *  but sizes as even as possible (minimum sum of squares, dynamic programming). */
function packUnits(units, cap, balance) {
  const g = [];
  let cur = [], n = 0;
  for (const u of units) { if (cur.length && n + u.length > cap) { g.push(cur); cur = []; n = 0; } cur.push(u); n += u.length; }
  if (cur.length) g.push(cur);
  if (!balance || g.length < 2 || units.length > 400) return g.map((x) => x.flat());
  const U = units.length, G = g.length, pre = [0];
  for (const u of units) pre.push(pre[pre.length - 1] + u.length);
  const INF = Infinity;
  const cost = Array.from({ length: G + 1 }, () => new Array(U + 1).fill(INF));
  const from = Array.from({ length: G + 1 }, () => new Array(U + 1).fill(-1));
  cost[0][0] = 0;
  for (let k = 1; k <= G; k++) for (let j = 1; j <= U; j++) for (let i = j - 1; i >= 0; i--) {
    const w = pre[j] - pre[i];
    if (w > cap) break;
    if (cost[k - 1][i] === INF) continue;
    const c = cost[k - 1][i] + w * w;
    if (c < cost[k][j]) { cost[k][j] = c; from[k][j] = i; }
  }
  if (cost[G][U] === INF) return g.map((x) => x.flat());
  const out = [];
  for (let k = G, j = U; k > 0; k--) { const i = from[k][j]; out.unshift(units.slice(i, j).flat()); j = i; }
  return out;
}
/**
 * Ports (or circuits) of a surface. Options in d:
 *   balance    — ports of even size (15 tiles on 13-tile ports → 8 + 7, not 13 + 2)
 *   wholeLines — a port only takes whole lines (no restart in the middle of the screen); a line longer than a port is
 *                split in even parts
 * pattern 'straight' = one line per port.
 */
function buildChain(s, d, perPort) {
  // pre-cabled frames: the same cutting on lines of frames (cap in frames), flattened back to cabinets at the end
  const fr = frameOf(s);
  if (fr) return buildChainUnits(frameLines(s, d, fr).filter((l) => l.length), d, Math.max(1, Math.floor(perPort / fr.n))).map((pt) => pt.flat());
  return buildChainUnits(chainLines(s, d).filter((l) => l.length), d, perPort);
}
function buildChainUnits(lines, d, perPort) {
  const cap = Math.max(1, perPort);
  const straight = d.pattern === 'straight';
  if (straight || d.wholeLines) {
    const units = [];
    for (const l of lines) {
      if (l.length <= cap) units.push(l);
      else if (d.balance || d.wholeLines) units.push(...evenParts(l, Math.ceil(l.length / cap)));
      else for (let i = 0; i < l.length; i += cap) units.push(l.slice(i, i + cap));
    }
    return straight ? units : packUnits(units, cap, !!d.balance);
  }
  const flat = lines.flat();
  if (!flat.length) return [];
  if (d.balance) return evenParts(flat, Math.ceil(flat.length / cap));
  const ports = [];
  for (let i = 0; i < flat.length; i += cap) ports.push(flat.slice(i, i + cap));
  return ports;
}

/** Cable figures of a chain: jumper length (m, tile centre to tile centre), ports restarting mid-line, load of each port. */
export function chainStats(s, ports, perPort, d = {}) {
  const ti = tileInfo(s);
  const pn = s.panel;
  let mx, my;
  if (pn && pn.cabW && pn.cabH && pn.pxW && pn.pxH) { mx = pn.cabW / pn.pxW / 1000; my = pn.cabH / pn.pxH / 1000; const f = cabUnitFix(pn); if (f) { mx *= f.k; my *= f.k; } } else mx = my = (s.pitch > 0 ? s.pitch : 3.9) / 1000;
  const tw = ti.tw * mx, th = ti.th * my;
  let len = 0, mid = 0;
  const lines = chainLines(s, d);
  const firstOfLine = new Set(lines.filter((l) => l.length).map((l) => l[0].c + ',' + l[0].r));
  for (const port of ports) {
    for (let i = 1; i < port.length; i++) len += Math.hypot((port[i].c - port[i - 1].c) * tw, (port[i].r - port[i - 1].r) * th);
    if (port.length && !firstOfLine.has(port[0].c + ',' + port[0].r)) mid++;
  }
  const usage = ports.map((pt) => pt.length / Math.max(1, perPort));
  return { length: len, midStarts: mid, usage, minUsage: usage.length ? Math.min(...usage) : 0, maxUsage: usage.length ? Math.max(...usage) : 0 };
}

/** Load of every data port of a surface (0..1 of the port's pixel capacity). */
export function portUsage(s, processor) {
  const { ports, tilePx, portPx } = dataChain(s, processor);
  return ports.map((pt) => (pt.length * tilePx) / Math.max(1, portPx));
}

/**
 * Best data cabling for a surface, keeping its start corner (and « whole lines » when set): fewest ports, then no restart
 * mid-line, then the shortest jumpers, then even loads. Returns { flow, pattern, wholeLines, balance, ports, length, ... }.
 */
export function optimizeData(s, processor) {
  const d0 = s.data || {};
  const keepWhole = !!d0.wholeLines;              // « lignes entières » is the user's rule: kept by the optimiser
  const cands = [];
  for (const flow of ['rows', 'cols']) for (const pattern of ['serpentine', 'zigzag', 'straight']) for (const wholeLines of [true, false]) {
    if (pattern === 'straight' && !wholeLines) continue;
    if (keepWhole && !wholeLines) continue;
    const d = { ...d0, flow, pattern, wholeLines, balance: true };
    const ch = dataChain({ ...s, data: d }, processor);
    const st = chainStats(s, ch.ports, ch.perPort, d);
    const spread = st.maxUsage - st.minUsage;
    cands.push({ flow, pattern, wholeLines, balance: true, ports: ch.ports.length, ...st, spread, same: flow === (d0.flow || 'rows') ? 0 : 1 });
  }
  cands.sort((a, b) => a.ports - b.ports || a.midStarts - b.midStarts || a.length - b.length || a.spread - b.spread || a.same - b.same);
  // lengths within 1 % are a tie: keep the user's flow
  const best = cands[0];
  const tie = cands.find((c) => c.ports === best.ports && c.midStarts === best.midStarts && c.length <= best.length * 1.01 && c.same === 0);
  return tie || best;
}

/** Real capacity of one port: { px, estimated, src, chain }. Custom = the typed px/port at 60 Hz 8 bit, scaled. */
export function portCapacity(proc) {
  proc = proc || {};
  const fps = Math.max(1, toNum(proc.fps, 60));
  const bd = [8, 10, 12].includes(toInt(proc.bitDepth, 8)) ? toInt(proc.bitDepth, 8) : 8;
  const P = PROCESSORS[proc.type];
  if (!P || !P.cap) {
    const base = toNum(proc.portPx, 650000);
    return { px: Math.floor(base * (60 / fps) * (8 / bd)), estimated: bd !== 8 || fps !== 60, src: '', chain: 0, custom: true };
  }
  const c = P.cap;
  const px = c.kind === 'nova' ? 0.95e9 / (c.bpp[bd] * fps) : c.base * (c.fps0 / fps) * c.bits[bd];
  return { px: Math.floor(px), estimated: (P.est || []).includes(bd), src: P.src || '', chain: P.chain || 0 };
}
/** Pixels per port, as the data sheets give them for this frame rate / bit depth. */
export function effPortPx(proc) { return portCapacity(proc).px; }
/** Colour depth used by a screen: its own (s.data.bitDepth) or the processor's. */
export function surfaceBitDepth(s, proc) { const b = toInt(s && s.data && s.data.bitDepth, 0); return [8, 10, 12].includes(b) ? b : toInt(proc && proc.bitDepth, 8); }
/** Share of a port the cabling may use (0.5–1): « charge max visée ». Old projects: 1. */
export function portHeadroom(proc) { const h = toNum(proc && proc.headroom, 100); return Math.min(1, Math.max(0.5, h / 100)); }

/**
 * Processors of the project (v1.50.189). p.processor holds the default model and the show-wide settings (frame rate,
 * bit depth, headroom, redundancy, naming, numbering rules). p.processor.units[k - 1] may give processor k its own model
 * ({ type, portsPerProc, portPx, chainMax, name }) and its fibre converters ({ cvt: { model, ports } }, e.g. NovaStar CVT10).
 * Processors without an entry use the default model. Global port numbers run processor after processor.
 */
export const CVT_MODELS = {
  CVT10: { label: 'NovaStar CVT10 (Pro)', ports: 10 },
  XD: { label: 'Brompton Tessera XD', ports: 10 },
  other: { label: '', ports: 10 }
};
/** Settings of processor k (1-based): the default ones with that processor's own model, if it has one. */
export function unitOf(proc, k) {
  const list = proc && Array.isArray(proc.units) ? proc.units : null;
  const u = list && k >= 1 ? list[k - 1] : null;
  const base = { ...(proc || {}) }; delete base.units;
  if (!u || typeof u !== 'object') return base;
  const m = { ...base };
  for (const key of ['type', 'portsPerProc', 'portPx', 'chainMax', 'name', 'cvt', 'ref']) if (u[key] !== undefined && u[key] !== null && u[key] !== '') m[key] = u[key];
  if (u.type && u.portsPerProc == null && PROCESSORS[u.type]) m.portsPerProc = PROCESSORS[u.type].portsPerProc;
  return m;
}
/** Does processor k have its own model (other than the default one)? */
export function unitHasOwn(proc, k) {
  const u = proc && Array.isArray(proc.units) ? proc.units[k - 1] : null;
  if (!u) return false;
  const m = unitOf(proc, k);
  // only what changes the cabling of a screen counts (capacity per port): another port count or fibre mode does not
  return (m.type || '') !== (proc.type || '') || (m.type === 'Custom' && toNum(m.portPx, 0) !== toNum(proc.portPx, 0));
}
/** Fibre converters of processor k: null, or { model, label, ports } (ports per converter). */
export function unitCvt(proc, k) {
  const u = unitOf(proc, k), c = u.cvt;
  if (!c || !c.model) return null;
  if (c.model === 'ref' || c.model === 'ref40') { const r = procRef(u.ref); return r && r.fibre ? { model: c.model, label: r.fibre.conv, ports: r.fibre.per, copy: c.model === 'ref' && !!r.fibre.copy } : null; }
  const M0 = CVT_MODELS[c.model] || CVT_MODELS.other;
  return { model: c.model, label: c.model === 'other' ? (c.label || 'CVT') : M0.label, ports: Math.max(1, toInt(c.ports, M0.ports)) };
}
/** v1.50.251: converters needed by processor k for `used` ports: { main, spare, onBackup }. main = one per `ports`
 *  ports used; spare = as many when the processor copies its fibre outputs (MX40 Pro: OPT3/4 copy of OPT1/2) or when a
 *  backup processor feeds its own converters (processor redundancy: onBackup). null without converters. */
export function cvtNeed(proc, k, used) {
  const cv = unitCvt(proc, k); if (!cv || !(used > 0)) return null;
  const main = Math.max(1, Math.ceil(used / Math.max(1, cv.ports)));
  const onBackup = (proc && proc.redundancy) === 'processor';
  return { main, spare: cv.copy || onBackup ? main : 0, onBackup, label: cv.label };
}
/** Main ports a processor can take: half of its ports when every main port is paired with its neighbour (Brompton loop). */
export function procMainCap(proc) {
  const ppp = Math.max(1, toInt(proc && proc.portsPerProc, 16));
  return (proc && proc.redundancy) === 'pair' ? Math.max(1, Math.floor(ppp / 2)) : ppp;
}
const unitMainCap = (proc, k) => procMainCap(unitOf(proc, k));
const unitPhysCap = (proc, k) => Math.max(1, toInt(unitOf(proc, k).portsPerProc, 16));
/** First global main-port number of processor k. */
export function procBase(proc, k) { let b = 1; for (let j = 1; j < k && j < 4096; j++) b += unitMainCap(proc, j); return b; }
/** Processor (1-based), physical port on it and first main number of that processor, for a global main-port index g. */
export function procSlot(proc, g) {
  let k = 1, b = 1;
  for (; k < 4096; k++) { const c = unitMainCap(proc, k); if (g < b + c) break; b += c; }
  const i = g - b + 1;
  return { proc: k, port: (proc && proc.redundancy) === 'pair' ? 2 * i - 1 : i, base: b };
}
/** Processor and port of a global PHYSICAL port index (port names: 2g − 1 / 2g with paired redundancy). */
export function physSlot(proc, idx) {
  let k = 1, b = 1;
  for (; k < 4096; k++) { const c = unitPhysCap(proc, k); if (idx < b + c) break; b += c; }
  const u = proc && Array.isArray(proc.units) ? proc.units[k - 1] : null;
  return { proc: k, port: idx - b + 1, name: (u && u.name) || '' };   // v1.50.251: name of the processor ({name} in the port names)
}
/** Processor (1, 2…) a screen is assigned to by the user, 0 = automatic (s.data.procPort: first port wanted on it). */
export function surfaceProc(s) {
  const k = toInt(s && s.data && s.data.proc, 0);
  return k >= 1 && k <= 64 ? k : 0;
}
/** Output a surface belongs to for the port allocation: the output of its first slice (outputs in project order). */
/** v1.50.236: lines (data ports) of a screen sent to another processor: s.data.lineProcs = [{ from, proc }] — from the
 *  own port `from` (0-based) on, the screen's ports go to processor `proc`, up to the next entry. Sorted, cleaned. */
export function lineProcs(s) {
  const a = s && s.data && Array.isArray(s.data.lineProcs) ? s.data.lineProcs : [];
  const seen = new Set();
  return a.map((x) => ({ from: toInt(x && x.from, 0), proc: toInt(x && x.proc, 0) }))
    .filter((x) => x.from >= 1 && x.proc >= 1 && x.proc <= 64 && !seen.has(x.from) && seen.add(x.from))
    .sort((x, y) => x.from - y.from);
}
/** Output (index in p.outputs) showing each own data port of s, from the slice holding its first cabinet; -1 = none. */
export function portOutputs(p, s, n) {
  const sls = (p.slices || []).filter((sl) => sl.surfaceId === s.id).map((sl) => ({ sl, o: p.outputs.findIndex((o) => o.id === sl.out) })).filter((x) => x.o >= 0).sort((a, b) => a.o - b.o);
  const outs = new Set(sls.map((x) => x.o));
  if (outs.size < 2) return null;                      // whole screen on one output: nothing to split
  const ti = tileInfo(s), info = chainInfo(p, s, 'data'), ch = kindChains(p, s, 'data');
  const res = [];
  info.forEach((ci, k) => {
    if (!ci.own) return;
    const t0 = (ch[k] || [])[0];
    let o = -1;
    if (t0) {
      const x = (t0.c + 0.5) * ti.tw, y = (t0.r + 0.5) * ti.th;
      const hit = sls.find(({ sl }) => { const r = sl.src || {}; return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h; });
      if (hit) o = hit.o;
    }
    res.push(o);
  });
  for (let k = 0; k < res.length; k++) if (res[k] < 0) res[k] = k ? res[k - 1] : (res.find((v) => v >= 0) ?? -1);
  return res.length === n ? res : null;
}
/** Pieces of a screen's ports for the allocation: [{ k0, n, k (processor, 0 = auto), o (output) }]. One piece unless
 *  lines go to another processor (lineProcs) or, in auto mode with « one output per processor », the screen is cut over
 *  several outputs (a screen wider than 4K split on output 1 and 2: each half gets its own processor). */
export function screenPieces(p, s, n, byOut = true) {
  if (!n) return [];
  const k0 = surfaceProc(s), o0 = surfaceOutputIndex(p, s);
  const cuts = lineProcs(s).filter((x) => x.from < n);
  const outs = byOut ? portOutputs(p, s, n) : null;
  const pieces = [];
  let cur = null;
  for (let k = 0; k < n; k++) {
    const lp = cuts.filter((x) => x.from <= k).pop();
    const proc = lp ? lp.proc : k0;
    const o = !proc && outs ? outs[k] : (outs && lp ? outs[lp.from] : o0);
    const key = proc + '|' + (proc ? (lp ? lp.from : -1) : o);
    if (!cur || cur.key !== key) { cur = { key, k0: k, n: 0, k: proc, o: proc ? o0 : (o >= 0 ? o : o0) }; pieces.push(cur); }
    cur.n++;
  }
  return pieces.map(({ key, ...x }) => x);
}
/** Global main-port number of the own port k of s (portStarts result). */
export function portG(st, s, k) {
  const m = st && st.__map && st.__map[s.id];
  return m ? (m[k] ?? (m[m.length - 1] + 1 + k - m.length)) : ((st && st[s.id]) || 1) + k;
}
function surfaceOutputIndex(p, s) {
  let best = Infinity;
  for (const sl of p.slices || []) if (sl.surfaceId === s.id) { const i = p.outputs.findIndex((o) => o.id === sl.out); if (i >= 0 && i < best) best = i; }
  return best;
}
/**
 * First global port index of every surface.
 * Auto numbering follows the list order with two rig rules (processor settings, both on by default):
 *   outPerProc — one media-server output per processor: the screens of an output are grouped and each output starts on a
 *                new processor (an output bigger than one processor takes as many whole processors as it needs);
 *   noSplit    — a screen never straddles two processors: if its ports do not fit in what is left, it starts on the next
 *                one (a screen needing more ports than one processor starts on a fresh processor).
 * Manual numbering (autoNumber off) keeps each surface's portStart.
 */
export function portStarts(p) {
  useProjectProcRefs(p && p.processor);
  const res = {};
  const proc = p.processor || {};
  let total = 0;
  if (proc.autoNumber === false) {
    for (const s of p.surfaces) {
      const n = s.kind === 'proj' ? 0 : ownChainCount(p, s, 'data');
      // v1.50.251: a screen given a processor counts its first port on that processor (port 1 of processor 2 = the first
      // port after processor 1); without a processor the number stays global
      const k = surfaceProc(s), st0 = Math.max(1, toInt(s.data.portStart, 1));
      const start = k ? procBase(proc, k) + st0 - 1 : st0;
      res[s.id] = start; total = Math.max(total, start + n - 1);
    }
    res.__total = total;
    return res;
  }
  const byOut = proc.outPerProc !== false;
  const noSplit = proc.noSplit !== false;
  // v1.50.236: a screen is placed as pieces (lines sent to another processor, halves of a screen cut over two outputs)
  const list = [];
  p.surfaces.forEach((s, i) => {
    const n = s.kind === 'proj' ? 0 : ownChainCount(p, s, 'data');
    const pcs = n ? screenPieces(p, s, n, byOut) : [];
    if (!pcs.length) { list.push({ s, i, o: byOut ? surfaceOutputIndex(p, s) : 0, n: 0, k: surfaceProc(s), k0: 0 }); return; }
    for (const pc of pcs) list.push({ s, i, o: byOut ? pc.o : 0, n: pc.n, k: pc.k, k0: pc.k0, nt: n });
  });
  if (byOut) list.sort((a, b) => (a.o - b.o) || (a.i - b.i) || (a.k0 - b.k0));
  const map = {};
  const place = (it, a) => {
    if (!it.k0) res[it.s.id] = a;
    if (it.k0 || list.some((x) => x !== it && x.s === it.s && x.n)) { const m = map[it.s.id] = map[it.s.id] || []; for (let j = 0; j < it.n; j++) m[it.k0 + j] = a + j; }
  };
  const fresh = (g) => { const sl = procSlot(proc, g); return g === sl.base ? g : procBase(proc, sl.proc + 1); };   // first port of the next processor
  // v1.50.188: a screen can be given a processor (s.data.proc = 1, 2…). Those screens are placed first, from the first
  // free port of their processor, in list order; the other screens then fill the free ports with the rules above.
  const used = [];                                            // [first, last] global port ranges already taken
  const clash = (a, n) => used.find(([x, y]) => a <= y && a + n - 1 >= x);
  // v1.50.190: pixel load of each processor, against the load capacity of its reference (MX40 Pro: 9 M px)
  const pxUsed = {}, maxPxOf = (k) => { const r = procRef(unitOf(proc, k).ref); return r && r.maxPx ? r.maxPx : Infinity; };
  const pxSpread = (a, n, ppx) => { const out = {}; for (let g = a; g < a + n; g++) { const k = procSlot(proc, g).proc; out[k] = (out[k] || 0) + ppx; } return out; };
  const addPx = (a, n, ppx) => { for (const [k, v] of Object.entries(pxSpread(a, n, ppx))) pxUsed[k] = (pxUsed[k] || 0) + v; };
  const pxOver = (a, n, ppx) => { for (const [k, v] of Object.entries(pxSpread(a, n, ppx))) if ((pxUsed[k] || 0) > 0 && (pxUsed[k] || 0) + v > maxPxOf(+k)) return +k; return 0; };
  const ppxOf = (it) => (it.n ? Math.max(0, (it.s.w || 0) * (it.s.h || 0)) / (it.nt || it.n) : 0);   // pixels per port of the whole screen
  for (const it of list.filter((x) => x.k && x.n).sort((x, y) => (x.k - y.k) || (list.indexOf(x) - list.indexOf(y)))) {
    const pp = it.k0 ? 0 : toInt(it.s.data && it.s.data.procPort, 0);   // first port wanted on that processor (0 = first free one)
    let a = procBase(proc, it.k) + (pp >= 1 && pp <= unitMainCap(proc, it.k) ? pp - 1 : 0), c, guard = 0;
    while ((c = clash(a, it.n)) && guard++ < 10000) a = c[1] + 1;
    place(it, a); used.push([a, a + it.n - 1]); addPx(a, it.n, ppxOf(it)); total = Math.max(total, a + it.n - 1);
  }
  let next = 1, lastOut = null;
  for (const it of list) {
    if (it.k && it.n) continue;
    if (!it.n) { res[it.s.id] = it.k ? procBase(proc, it.k) : next; continue; }
    if (byOut && lastOut !== null && it.o !== lastOut) next = fresh(next);
    lastOut = it.o;
    for (let guard = 0; guard < 10000; guard++) {
      if (noSplit) {
        const sl = procSlot(proc, next), cap = unitMainCap(proc, sl.proc), u = next - sl.base;
        if (u && (it.n > cap || u + it.n > cap)) next = fresh(next);
      }
      // a processor of another model is kept for the screens assigned to it (their cabling uses its port capacity)
      const sl = procSlot(proc, next);
      if (unitHasOwn(proc, sl.proc)) { next = procBase(proc, sl.proc + 1); continue; }
      const c = clash(next, it.n);
      if (c) { next = c[1] + 1; continue; }
      const op = pxOver(next, it.n, ppxOf(it));       // a loaded processor that this screen would push over its pixel capacity
      if (op) { next = procBase(proc, op + 1); continue; }
      break;
    }
    place(it, next); used.push([next, next + it.n - 1]); addPx(next, it.n, ppxOf(it));
    next += it.n;
    total = Math.max(total, next - 1);
  }
  if (Object.keys(map).length) res.__map = map;
  res.__total = total;
  return res;
}
/* ---- v1.50.195: processor list management (fixed rig, video source, delete / move / duplicate) ---- */
/** Number of processors declared in the project (units list), at least 1. */
export function procDeclared(proc) {
  const list = proc && Array.isArray(proc.units) ? proc.units : [];
  return Math.max(1, list.length);
}
/** Fixed list of processors (the rig is imposed): auto never goes past the declared processors. */
export function procFixed(proc) { return !!(proc && proc.fixedList); }
/** Video source of processor k: { label, of } — of = processor whose signal it shares (0 = its own source). */
export function procSource(proc, k) {
  const list = proc && Array.isArray(proc.units) ? proc.units : [];
  const u = list[k - 1] || {};
  const of = toInt(u.srcOf, 0);
  if (of >= 1 && of !== k) {
    const v = list[of - 1] || {};
    return { label: String(v.src || '').trim(), of };
  }
  return { label: String(u.src || '').trim(), of: 0 };
}
/** Screens that do not fit in a fixed list of processors: their ports land past the last declared processor
 *  (auto overflow) or they are assigned to a processor that is no longer declared. */
export function unplacedScreens(p) {
  const pr = p && p.processor;
  if (!procFixed(pr)) return [];
  const n = procDeclared(pr), st = portStarts(p), out = [];
  for (const s of p.surfaces) {
    if (s.kind === 'proj') continue;
    const c = ownChainCount(p, s, 'data'); if (!c) continue;
    let last = 0; for (let k = 0; k < c; k++) last = Math.max(last, procSlot(pr, portG(st, s, k)).proc);
    if (last > n || surfaceProc(s) > n || lineProcs(s).some((x) => x.proc > n)) out.push(s);
  }
  return out;
}
/** v1.50.251: manual port numbering — groups of screens sharing ports: [[name, name…], …] (empty when none or auto). */
export function manualPortClashes(p) {
  const pr = p && p.processor; if (!pr || pr.autoNumber !== false) return [];
  const st = portStarts(p), rs = [];
  for (const s of p.surfaces) { if (s.kind === 'proj') continue; const n = ownChainCount(p, s, 'data'); if (n) rs.push({ s, a: st[s.id], b: st[s.id] + n - 1 }); }
  const groups = [], seen = new Set();
  for (const x of rs) {
    if (seen.has(x)) continue;
    const g = rs.filter((y) => y !== x && !seen.has(y) && y.a <= x.b && y.b >= x.a);
    if (g.length) { seen.add(x); g.forEach((y) => seen.add(y)); groups.push([x.s.name, ...g.map((y) => y.s.name)]); }
  }
  return groups;
}
/** Renumber the screens' processor after a change of the list: map(old k) -> new k (0 = back to Auto). */
function remapSurfaceProcs(p, map) {
  for (const s of p.surfaces || []) {
    const k = surfaceProc(s); if (!k) continue;
    const nk = map(k);
    if (!nk) { delete s.data.proc; delete s.data.procPort; } else s.data.proc = nk;
  }
  for (const u of p.processor.units || []) if (u && u.srcOf) { const nk = map(toInt(u.srcOf, 0)); if (nk) u.srcOf = nk; else delete u.srcOf; }
}
function unitsList(p) {
  const pr = p.processor;
  if (!Array.isArray(pr.units)) pr.units = [];
  return pr.units;
}
/** Remove processor k: its screens go back to Auto, the next processors move down one number. */
export function deleteProcUnit(p, k) {
  const list = unitsList(p);
  while (list.length < k) list.push(null);
  list.splice(k - 1, 1);
  remapSurfaceProcs(p, (j) => (j === k ? 0 : j > k ? j - 1 : j));
  while (list.length && !list[list.length - 1]) list.pop();
  if (!list.length) delete p.processor.units;
}
/** Swap processors k and j (numbers, models, screens assigned to them). */
export function swapProcUnits(p, k, j) {
  if (k === j || k < 1 || j < 1) return;
  const list = unitsList(p);
  while (list.length < Math.max(k, j)) list.push(null);
  const t = list[k - 1]; list[k - 1] = list[j - 1]; list[j - 1] = t;
  for (let i = 0; i < list.length; i++) if (!list[i]) list[i] = { keep: 1 };
  remapSurfaceProcs(p, (x) => (x === k ? j : x === j ? k : x));
}
/** Add a processor after the last one: a copy of processor k (same model, outputs), optionally sharing its video signal. */
export function addProcUnit(p, k = 0, sameSignal = false) {
  const list = unitsList(p);
  const n = Math.max(list.length, k);
  while (list.length < n) list.push({ keep: 1 });
  const src = k ? { ...(list[k - 1] || {}) } : {};
  delete src.name; delete src.src; delete src.srcOf;
  const u = { ...src, keep: 1 };
  if (k && sameSignal) u.srcOf = k;
  list.push(u);
  for (let i = 0; i < list.length; i++) if (!list[i]) list[i] = { keep: 1 };
  return list.length;
}

/** Screens whose ports still straddle two processors (only possible when a screen needs more ports than one processor). */
export function splitScreens(p) {
  const st = portStarts(p), out = [];
  for (const s of p.surfaces) {
    const n = s.kind === 'proj' ? 0 : ownChainCount(p, s, 'data');
    if (!n) continue;
    // v1.50.236: only an unwanted straddle counts (lines sent to another processor, halves of a screen on two outputs: by design)
    const byOut = p.processor.outPerProc !== false;
    for (const pc of screenPieces(p, s, n, byOut)) {
      const a = procSlot(p.processor, portG(st, s, pc.k0)).proc, b = procSlot(p.processor, portG(st, s, pc.k0 + pc.n - 1)).proc;
      if (a !== b) { out.push({ s, from: a, to: b, n }); break; }
    }
  }
  return out;
}

/** Port name presets for the « template » naming ({n} global number, {proc} processor, {port} port on it, {port2} 2 digits,
 *  {side} A / B with processor redundancy). */
export const PORT_TEMPLATES = ['P{n}', '{proc}:{port2}', '{side}{proc}-{port}', 'S{proc2}-P{port2}', 'Port {port}', 'XD{proc}·{port}', 'Out {n}'];
export function formatPortTemplate(tpl, idx, ppp, side, slot) {
  const proc = slot ? slot.proc : Math.ceil(idx / ppp), port = slot ? slot.port : ((idx - 1) % ppp) + 1;
  return String(tpl || 'P{n}').replace(/\{n\}/g, idx).replace(/\{proc\}/g, proc).replace(/\{proc2\}/g, String(proc).padStart(2, '0')).replace(/\{port2\}/g, String(port).padStart(2, '0')).replace(/\{port\}/g, port).replace(/\{side\}/g, side || '').replace(/\{name\}/g, (slot && slot.name) || String(proc));
}
/** Brompton Tessera XD boxes of processor k (v1.50.236): ports per XD (10), or 0 when the processor does not feed XDs.
 *  An SX40 drives its 4 × 10G outputs into XD boxes named A, B, C, D; the data cables take the XD name (A1…A10, B1…). */
export function unitXdPer(proc, k) {
  const cv = unitCvt(proc, k);
  if (cv && (cv.model === 'XD' || /Tessera XD/i.test(cv.label || ''))) return Math.max(1, toInt(cv.ports, 10));
  const u = unitOf(proc, k), r = procRef(u.ref);
  return r && r.fibre && /Tessera XD/i.test(r.fibre.conv || '') && r.fibre.only ? Math.max(1, toInt(r.fibre.per, 10)) : 0;
}
/** Letter of the XD box that carries port `port` (1-based) of a processor whose XDs have `per` ports: A, B, C, D… */
export const xdLetter = (port, per) => { const i = Math.floor((port - 1) / Math.max(1, per)); return i < 26 ? String.fromCharCode(65 + i) : 'X' + (i + 1); };
/** Several processors in the project? (port names then carry the processor number) */
function multiProc(p, N) {
  if (!(N >= 1)) return false;
  const pr = p.processor || {};
  return procSlot(pr, N).proc > 1 || (procFixed(pr) && procDeclared(pr) > 1);
}
function fmtPort(p, idx, prefix, multi) {
  const ppp = Math.max(1, toInt(p.processor.portsPerProc, 16));
  // Brompton XD boxes: « A3 » (XD A, port 3), « 2B7 » with several processors — unless the user chose his own template
  if (p.processor.portLabel !== 'tpl' && p.processor.portLabel !== 'mb') {
    const sl = physSlot(p.processor, idx), per = unitXdPer(p.processor, sl.proc);
    if (per) return `${prefix ? prefix + '·' : ''}${multi ? sl.proc : ''}${xdLetter(sl.port, per)}${((sl.port - 1) % per) + 1}`;
  }
  if (p.processor.portLabel === 'tpl') {
    const tpl = p.processor.portTpl || 'P{n}';
    // processor redundancy and no {side} in the template: add the A / B in front so main and backup stay distinct
    const name = formatPortTemplate(tpl, idx, ppp, prefix, physSlot(p.processor, idx));
    return prefix && !tpl.includes('{side}') ? prefix + (/^[A-Za-z]/.test(name) ? ' ' : '') + name : name;
  }
  if (p.processor.portLabel === 'num') return `${prefix}${idx}`;
  if (p.processor.portLabel === 'proc') {
    const { proc, port } = physSlot(p.processor, idx);
    return `${prefix}${proc}:${String(port).padStart(2, '0')}`;
  }
  if (p.processor.portLabel === 'nova') {        // « S01-P02 » : sending card / processor 01, port 02, as in NovaLCT (v1.50.199)
    const { proc, port } = physSlot(p.processor, idx);
    return `${prefix}S${String(proc).padStart(2, '0')}-P${String(port).padStart(2, '0')}`;
  }
  if (p.processor.portLabel === 'pd') {          // « 1-18 » : processor 1, line 18 (v1.50.196)
    const { proc, port } = physSlot(p.processor, idx);
    return `${prefix}${proc}-${port}`;
  }
  return `${prefix || 'P'}${idx}`;
}

/** Physical position « processor:port » (2:02) of the main port g — shown next to a continuous name (P18) when the
 *  project has several processors (v1.50.196); null when the port names already carry it. */
export function portPos(p, g) {
  const pr = p.processor || {};
  if (pr.portLabel === 'proc' || pr.portLabel === 'pd' || pr.portLabel === 'nova' || (pr.portLabel === 'tpl' && /\{proc2?\}/.test(pr.portTpl || '')) || (pr.portLabel === 'mb' && /\{proc2?\}/.test(pr.mbMain || ''))) return null;
  const idx = (pr.redundancy || 'none') === 'pair' ? 2 * g - 1 : g;
  const { proc, port } = physSlot(pr, idx);
  if (pr.portLabel !== 'tpl' && pr.portLabel !== 'mb' && unitXdPer(pr, proc)) return null;   // « 2B7 » already says it
  return `${proc}:${String(port).padStart(2, '0')}`;
}
/** v1.50.322: fibre converter of a port — port n (1-based main port on processor k) → { cvt, port } (CVT10 n° and its
 *  output), or null when processor k has no converter. With paired redundancy the main port is the odd physical one. */
export function cvtOfPort(proc, k, n) {
  const cv = unitCvt(proc, k); if (!cv || !(n >= 1)) return null;
  const phys = (proc && proc.redundancy) === 'pair' ? 2 * n - 1 : n, per = Math.max(1, cv.ports);
  return { cvt: Math.ceil(phys / per), port: ((phys - 1) % per) + 1 };
}
/** « CVT2·03 » for the global main port g, or null (no converter on its processor). */
export function cvtPos(p, g) {
  const pr = p.processor || {};
  const sl = procSlot(pr, g), c = cvtOfPort(pr, sl.proc, g - sl.base + 1);
  return c ? `CVT${c.cvt}·${String(c.port).padStart(2, '0')}` : null;
}
/** Colour given to the processor that carries the main port g (Project processors), or null. */
export function portProcColor(p, g) {
  const pr = p.processor || {};
  const list = Array.isArray(pr.units) ? pr.units : [];
  if (!list.some((u) => u && u.color)) return null;
  const idx = (pr.redundancy || 'none') === 'pair' ? 2 * g - 1 : g;
  const u = list[physSlot(pr, idx).proc - 1];
  return u && /^#[0-9a-f]{6}$/i.test(u.color || '') ? u.color : null;
}
/** Labels { main, backup } of every port of a surface. */
export function portLabels(p, s) {
  const st = portStarts(p);
  const N = st.__total;
  const red = p.processor.redundancy || 'none';
  const ppp0 = Math.max(1, toInt(p.processor.portsPerProc, 16));
  const mp = multiProc(p, N);
  const lab = (g) => {
    // v1.50.203: names « Main / Backup » set by the user (M1 / S1, Main 1 / Backup 1…): {n} = port number
    if (p.processor.portLabel === 'mb') {
      const slot = physSlot(p.processor, red === 'pair' ? 2 * g - 1 : g);
      const pn = red === 'pair' ? Math.ceil(slot.port / 2) : slot.port;   // {p}: number of the port on its processor (main ports)
      const f = (tpl) => formatPortTemplate(String(tpl).replace(/\{p\}/g, pn), g, ppp0, '', slot);
      return { g, main: f(p.processor.mbMain || 'M{p}'), backup: red === 'none' ? null : f(p.processor.mbBackup || 'S{p}') };
    }
    if (red === 'processor') return { g, main: fmtPort(p, g, 'A', mp), backup: fmtPort(p, g, 'B', mp) };
    if (red === 'pair') return { g, main: fmtPort(p, 2 * g - 1, '', mp), backup: fmtPort(p, 2 * g, '', mp) };   // closed loop on the neighbour port (1→2, 3→4: Brompton)
    if (red === 'port') return { g, main: fmtPort(p, g, '', mp), backup: 'R·' + fmtPort(p, g + N, '', mp) };
    return { g, main: fmtPort(p, g, '', mp), backup: null };
  };
  // a piece continuing another screen's cable takes the number of the screen where the port starts
  // (cont: comes from another screen, next: goes on to another screen, off: cabinets before it on the cable, total: cabinets on the port)
  return chainInfo(p, s, 'data').map((ci, k) => {
    const rs = ci.own ? s : getSurface(p, ci.root.sid);
    const g = portG(st, rs, ownIndex(p, rs, 'data', ci.own ? k : ci.root.k));
    const l = lab(g);
    l.cont = !ci.own; l.next = !!ci.next; l.off = ci.index; l.total = ci.total;
    l.fromName = ci.prev ? (getSurface(p, ci.prev.split(':')[0]) || {}).name || '' : ''; l.toName = ci.next ? (getSurface(p, ci.next.split(':')[0]) || {}).name || '' : '';
    if (l.next) l.backup = null;   // the redundant loop leaves from the last cabinet of the whole cable
    return l;
  });
}
/** Global circuit number of every power circuit of s (a piece continuing another screen's circuit takes its number). */
export function circuitNumbers(p, s) {
  const cs = circuitStarts(p);
  return chainInfo(p, s, 'power').map((ci, k) => {
    const rs = ci.own ? s : getSurface(p, ci.root.sid);
    return { n: (cs[rs.id] || 1) + ownIndex(p, rs, 'power', ci.own ? k : ci.root.k), cont: !ci.own, next: !!ci.next, off: ci.index, total: ci.total,
      fromName: ci.prev ? (getSurface(p, ci.prev.split(':')[0]) || {}).name || '' : '', toName: ci.next ? (getSurface(p, ci.next.split(':')[0]) || {}).name || '' : '' };
  });
}

export function surfaceStats(p, s) {
  if (s.kind === 'proj') return { tiles: 0, ports: 0, circuits: 0, wattsMax: 0, wattsAvg: 0, kg: 0 };
  const ti = tileInfo(s);
  const tiles = Math.max(0, ti.total);
  const units = Math.max(0, screenUnits(s));   // custom cabinet shapes: power and weight pro rata of their area
  const pw = s.power || {};
  return {
    tiles,
    ports: ownChainCount(p, s, 'data'),
    circuits: ownChainCount(p, s, 'power'),
    wattsMax: units * toNum(pw.wattsMax, 0),
    wattsAvg: units * toNum(pw.wattsAvg, 0),
    kg: units * toNum(pw.kg, 0)
  };
}

/** First global circuit number of every surface: continued in list order (power.autoNumber) or per surface (circuitStart). */
export function circuitStarts(p) {
  const res = {};
  let next = 1;
  for (const s of p.surfaces) {
    const n = ownChainCount(p, s, 'power');
    const start = p.power && p.power.autoNumber !== false ? next : Math.max(1, toInt(s.power && s.power.circuitStart, 1));
    res[s.id] = start;
    next = Math.max(next, start + n);
  }
  return res;
}

export function cablingSummary(p) {
  useProjectProcRefs(p && p.processor);
  const tot = { ports: 0, circuits: 0, wattsMax: 0, wattsAvg: 0, kg: 0, tiles: 0, per: {} };
  for (const s of p.surfaces) {
    const st = surfaceStats(p, s);
    tot.per[s.id] = st;
    for (const k of ['ports', 'circuits', 'wattsMax', 'wattsAvg', 'kg', 'tiles']) tot[k] += st[k];
  }
  const ppp = Math.max(1, toInt(p.processor.portsPerProc, 16));
  const red = p.processor.redundancy || 'none';
  const last = portStarts(p).__total, mains = Math.max(tot.ports, last);
  tot.mainPorts = mains;
  tot.backupPorts = red === 'none' ? 0 : mains;
  // the processors needed to hold every port (never fewer, even when manual numbering stacks screens on the same ports:
  // 1.50.251 counted up to the highest port number only, so 126 ports stacked on ports 1–15 gave « 2 processors »)
  tot.mainProcs = !mains ? 0 : red === 'port' ? physSlot(p.processor, 2 * mains).proc : procSlot(p.processor, mains).proc;
  tot.portClash = manualPortClashes(p).length;
  // manual numbering with screens on the same ports: count what the automatic rules would need (one output per
  // processor, no screen across two processors) — the manual port numbers cannot say how many processors the rig needs
  if (tot.portClash && mains) {
    const pa = { ...p, processor: { ...p.processor, autoNumber: true } }, tAuto = portStarts(pa).__total;
    const nAuto = red === 'port' ? physSlot(pa.processor, 2 * tAuto).proc : procSlot(pa.processor, tAuto).proc;
    if (nAuto > tot.mainProcs) tot.mainProcs = nAuto;
  }
  // v1.50.253: one media-server output per processor (rule on by default): never fewer processors than outputs feeding
  // LED screens — also with manual numbering, where the ports alone do not say it
  if (mains && p.processor.outPerProc !== false) {
    const leds = new Set(p.surfaces.filter((s) => s.kind !== 'proj' && ownChainCount(p, s, 'data')).map((s) => s.id));
    tot.ledOutputs = new Set((p.slices || []).filter((sl) => leds.has(sl.surfaceId)).map((sl) => sl.out)).size;
    if (tot.ledOutputs > tot.mainProcs) { tot.mainProcs = tot.ledOutputs; tot.procsByOutputs = true; }
  }
  tot.backupProcs = red === 'processor' ? tot.mainProcs : 0;
  void ppp;
  tot.procs = tot.mainProcs + tot.backupProcs;
  tot.effPortPx = effPortPx(p.processor);
  // load per phase (three-phase supply: circuits on L1 / L2 / L3 in turn)
  tot.phaseW = [0, 0, 0];
  if (toInt(p.power.phases, 1) >= 3 || hasDistros(p.power)) {
    const cs = circuitStarts(p);
    for (const s of p.surfaces) {
      if (s.kind === 'proj') continue;
      const w = toNum(p.power.basis === 'avg' ? (s.power.wattsAvg || s.power.wattsMax) : s.power.wattsMax, 0);
      const nums = circuitNumbers(p, s);
      powerChain(s, p.power, p.cabling).circuits.forEach((c, k) => { const g = nums[k] ? nums[k].n : cs[s.id] + k; const ph = circuitPhase(p.power, g, p); tot.phaseW[ph ? +ph.slice(1) - 1 : hasDistros(p.power) ? 0 : (g - 1) % 3] += tileUnits(s, c) * w; });
    }
  }
  return tot;
}

/** Viewing distance from pixel pitch (rule of thumb: min = pitch mm in metres, optimal = ×3). */
export function viewingDistance(pitch) {
  if (!pitch || pitch <= 0) return null;
  return { min: Math.round(pitch * 10) / 10, opt: Math.round(pitch * 3 * 10) / 10 };
}
export function kva(watts, pf) { return watts / 1000 / Math.max(0.1, toNum(pf, 0.95)); }

// ------------------------------------------------------------------ animation loop length
/** Period (s) of one full animation cycle for a style (null = no motion). */
export function animPeriod(st) {
  const a = st && st.anim;
  if (!a || !a.enabled) return null;
  const sp = Math.max(0.05, toNum(a.speed, 1));
  if (a.type === 'blink') return 2 / sp;           // on/off pair
  if (FX_PERIOD[a.type]) return FX_PERIOD[a.type] / sp;   // v1.50.310 effects (animfx.js)
  return 8 / sp;                                    // scan, bar, cross, sweep (v1.50.311: twice as slow)
}

/**
 * Seamless loop length (s) of a view: least common multiple of every visible surface's period
 * (surfaces can override speed). Falls back to the longest period if the LCM exceeds maxLen.
 */
export function loopDuration(p, view, maxLen = 120) {
  const surf = view === 'comp' ? p.surfaces : [...new Set(p.slices.filter((sl) => sl.out === view).map((sl) => sl.surfaceId))].map((id) => getSurface(p, id));
  const periods = [...new Set(surf.filter((s) => s && s.visible !== false).map((s) => animPeriod(effStyle(p, s))).filter(Boolean))];
  if (!periods.length) return null;
  // every period is 80/m s (speed steps of 0.05) -> LCM = 80 / gcd(m)
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const ms = periods.map((v) => Math.max(1, Math.round(80 / v)));
  const exact = periods.every((v, i) => Math.abs(80 / ms[i] - v) < 1e-6);
  const g = ms.reduce((acc, m) => gcd(acc, m));
  const lcm = 80 / g;
  if (!exact || lcm > maxLen) return { seconds: Math.max(...periods), exact: false };
  return { seconds: lcm, exact: true };
}

// ------------------------------------------------------------------ rigid transform of several screens (groups)
/** Rotation matrix (row-major 3×3) of Euler degrees, order YXZ as in the 3D stage (R = Ry · Rx · Rz). */
export function rotYXZ(rx, ry, rz) {
  const D = Math.PI / 180, a = rx * D, b = ry * D, c = rz * D;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [cb * cc + sb * sa * sc, -cb * sc + sb * sa * cc, sb * ca, ca * sc, ca * cc, -sa, -sb * cc + cb * sa * sc, sb * sc + cb * sa * cc, cb * ca];
}
/** Euler degrees (YXZ) of a rotation matrix: { rx, ry, rz }. */
export function eulerYXZ(R) {
  const D = 180 / Math.PI, sa = Math.max(-1, Math.min(1, -R[5]));
  const rx = Math.asin(sa);
  if (Math.abs(sa) < 0.99999) return { rx: rx * D, ry: Math.atan2(R[2], R[8]) * D, rz: Math.atan2(R[3], R[4]) * D };
  return { rx: rx * D, ry: Math.atan2(-R[6], R[0]) * D, rz: 0 };
}
const mul3 = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
const tr3 = (A) => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
/** Centre of a set of screens (middle of their positions' extent), in metres. */
export function groupPivot(p, ids) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const id of ids) { const s = getSurface(p, id); if (!s) continue; ['x', 'y', 'z'].forEach((k, i) => { const v = +s.stage[k] || 0; lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); }); }
  return lo[0] === Infinity ? { x: 0, y: 0, z: 0 } : { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2 };
}
/** Moves a set of screens as one block. */
export function groupTranslate(p, ids, dx, dy, dz) {
  for (const id of ids) { const s = getSurface(p, id); if (!s) continue; s.stage.x = r4((+s.stage.x || 0) + dx); s.stage.y = r4((+s.stage.y || 0) + dy); s.stage.z = r4((+s.stage.z || 0) + dz); s.stage.placed = true; }
}
/** Turns a set of screens as one block around their centre: world rotation D (3×3) applied to positions and orientations. */
export function groupRotate(p, ids, D, pivot = groupPivot(p, ids)) {
  for (const id of ids) {
    const s = getSurface(p, id); if (!s) continue;
    const v = [(+s.stage.x || 0) - pivot.x, (+s.stage.y || 0) - pivot.y, (+s.stage.z || 0) - pivot.z];
    s.stage.x = r4(pivot.x + D[0] * v[0] + D[1] * v[1] + D[2] * v[2]);
    s.stage.y = r4(pivot.y + D[3] * v[0] + D[4] * v[1] + D[5] * v[2]);
    s.stage.z = r4(pivot.z + D[6] * v[0] + D[7] * v[1] + D[8] * v[2]);
    const e = eulerYXZ(mul3(D, rotYXZ(+s.stage.rx || 0, +s.stage.ry || 0, +s.stage.rz || 0)));
    s.stage.rx = r4(e.rx); s.stage.ry = r4(e.ry); s.stage.rz = r4(e.rz); s.stage.placed = true;
  }
}
/** Rotation taking the reference screen from its current orientation to (rx, ry, rz): D = Rnew · Roldᵀ. */
export function deltaRotation(ref, rx, ry, rz) {
  return mul3(rotYXZ(rx, ry, rz), tr3(rotYXZ(+ref.stage.rx || 0, +ref.stage.ry || 0, +ref.stage.rz || 0)));
}
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;   // + 0: no -0

// ------------------------------------------------------------------ 3D anchor point of a screen
// The stage position of a screen is its centre; the anchor (centre or one of the 4 corners) is only how it is placed:
// the inspector shows / edits the anchor position, rotations turn around it, the 3D gizmo sits on it.
export const ANCHORS = ['c', 't', 'b', 'l', 'r', 'tl', 'tr', 'bl', 'br'];   // v1.50.314: middle of each edge too (top / bottom / left / right)
const ANCHOR_SIGN = { c: [0, 0], t: [0, 1], b: [0, -1], l: [-1, 0], r: [1, 0], tl: [-1, 1], tr: [1, 1], bl: [-1, -1], br: [1, -1] };
/** Vector centre → anchor (m, world), from the screen's flat size and orientation (stage values st, default s.stage). */
export function anchorOffset(p, s, a = (s.stage && s.stage.anchor) || 'c', st = s.stage) {
  const sg = ANCHOR_SIGN[a] || ANCHOR_SIGN.c;
  if (!sg[0] && !sg[1]) return [0, 0, 0];
  const m = surfaceMeters(p, s), ax = stageAxes({ rx: +st.rx || 0, ry: +st.ry || 0, rz: +st.rz || 0 });
  const hw = sg[0] * m.w / 2, hh = sg[1] * m.h / 2;
  return [0, 1, 2].map((i) => ax.right[i] * hw + ax.up[i] * hh);
}
/** World position of the screen's anchor point. */
export function anchorPos(p, s) {
  const o = anchorOffset(p, s);
  return { x: (+s.stage.x || 0) + o[0], y: (+s.stage.y || 0) + o[1], z: (+s.stage.z || 0) + o[2] };
}
/** Moves the screen so its anchor coordinate k ('x' | 'y' | 'z') equals v. */
export function setAnchorCoord(p, s, k, v) {
  const o = anchorOffset(p, s), i = { x: 0, y: 1, z: 2 }[k];
  s.stage[k] = r4(v - o[i]); s.stage.placed = true;
}
/** Sets one rotation (rx | ry | rz, degrees) keeping the anchor point where it is. */
export function setRotationAtAnchor(p, s, k, v) {
  const a = anchorPos(p, s);
  s.stage[k] = v; s.stage.placed = true;
  const o = anchorOffset(p, s);
  s.stage.x = r4(a.x - o[0]); s.stage.y = r4(a.y - o[1]); s.stage.z = r4(a.z - o[2]);
}

// ------------------------------------------------------------------ export signature
// Documents (technical file, screen sheets, opening guide) are signed with the company of the Pro licence holder
// (name + logo, set in Project › Signature); Free keeps « Video Bridge Solutions ». App setting, not saved in projects.
let BRAND = { name: 'Video Bridge Solutions', logo: '' };
export function setBrand(b) { BRAND = { name: String((b && b.name) || '').trim(), logo: String((b && b.logo) || '') }; }
export function getBrand() { return BRAND; }
/** Signature block of a document header: logo + company, then « date · Pixel2Pixel x.y ». esc: the module's HTML escaper. */
export function brandSig(esc, date, appVersion, sep = '<br>') {
  const b = BRAND;
  return `${b.logo ? `<img class="p2p-blogo" src="${b.logo}" alt="">` : ''}${b.name ? `<b class="p2p-bname">${esc(b.name)}</b>${sep}` : ''}${date} · Pixel2Pixel ${esc(appVersion || '')}`;
}

// ------------------------------------------------------------------ several compositions (v1.50.109)
/**
 * A project has one composition by default (p.composition + s.comp of every screen = the ACTIVE composition, read by all the
 * code). When the user adds one, p.comps lists them all: [{ id, name, composition: { w, h, bg, … }, layout: { screenId: { x, y,
 * rot, flip } } }] and p.compActive names the active one. Switching saves the active one into its entry and loads the other
 * into p.composition / s.comp; screens absent from the active composition carry s.noComp (not drawn, not exported to it).
 */
const cloneJ = (v) => JSON.parse(JSON.stringify(v));
export const compsOf = (p) => (Array.isArray(p.comps) && p.comps.length ? p.comps : null);
export const activeComp = (p) => { const l = compsOf(p); return l ? l.find((c) => c.id === p.compActive) || l[0] : null; };
export const inComp = (s) => !s.noComp;
function snapComp(p) {
  const layout = {};
  for (const s of p.surfaces) if (!s.noComp) layout[s.id] = cloneJ(s.comp);
  return { composition: cloneJ(p.composition), layout };
}
/** Turn the single composition into a list (first use of « new / duplicate »). */
export function ensureComps(p, name = 'Composition') {
  if (compsOf(p)) { if (!p.comps.some((c) => c.id === p.compActive)) p.compActive = p.comps[0].id; return; }
  p.comps = [{ id: uid('cmp'), name, ...snapComp(p) }];
  p.compActive = p.comps[0].id;
}
export function syncActiveComp(p) { const a = activeComp(p); if (a) Object.assign(a, snapComp(p)); }
export function switchComp(p, id) {
  if (!compsOf(p) || id === p.compActive) return false;
  const n = p.comps.find((c) => c.id === id); if (!n) return false;
  syncActiveComp(p);
  p.composition = { ...p.composition, ...cloneJ(n.composition) };
  for (const s of p.surfaces) {
    const L = n.layout && n.layout[s.id];
    if (L) { s.comp = { ...s.comp, ...cloneJ(L) }; delete s.noComp; } else s.noComp = true;
  }
  p.compActive = id;
  return true;
}
/** New composition (empty, same size) or a copy of the active one, placed after it and made active. Returns it. */
export function addComp(p, { name, duplicate = false } = {}) {
  ensureComps(p); syncActiveComp(p);
  const src = activeComp(p), i = p.comps.indexOf(src);
  const c = { id: uid('cmp'), name: name || `Composition ${p.comps.length + 1}`, composition: cloneJ(p.composition), layout: duplicate ? cloneJ(src.layout) : {} };
  p.comps.splice(i + 1, 0, c);
  switchComp(p, c.id);
  return c;
}
export function deleteComp(p, id) {
  const l = compsOf(p); if (!l || l.length <= 1) return false;
  if (id === p.compActive) switchComp(p, l[(l.findIndex((c) => c.id === id) + 1) % l.length].id);
  p.comps = l.filter((c) => c.id !== id);
  if (p.comps.length === 1) {                                         // back to a single composition: every screen in it again
    for (const s of p.surfaces) if (s.noComp) delete s.noComp;
    p.comps = []; delete p.compActive;
  }
  return true;
}
/** Screens in / out of the active composition (a screen added keeps its last position, or goes at the top left). */
export function setInComp(p, ids, on) {
  for (const s of p.surfaces) {
    if (!ids.includes(s.id)) continue;
    if (on) delete s.noComp; else if (compsOf(p)) s.noComp = true;
  }
}
/**
 * Send screens of the active composition to another one (same screens, never copied): their current position goes into the
 * target's layout; move = they leave the active composition, otherwise they belong to both. Returns the number sent.
 */
export function sendToComp(p, ids, targetId, { move = true } = {}) {
  ensureComps(p); syncActiveComp(p);
  const tgt = p.comps.find((c) => c.id === targetId); if (!tgt || targetId === p.compActive) return 0;
  tgt.layout = tgt.layout || {};
  let n = 0;
  for (const s of p.surfaces) if (ids.includes(s.id) && !s.noComp) { tgt.layout[s.id] = cloneJ(s.comp); if (move) s.noComp = true; n++; }
  syncActiveComp(p);
  return n;
}
/** New composition holding the given screens (moved out of the active one, or shared), made active. */
export function compFromSelection(p, ids, { name, move = true } = {}) {
  ensureComps(p); syncActiveComp(p);
  const src = activeComp(p);
  const c = addComp(p, { name });                                     // empty, active; screens keep their s.comp position
  for (const s of p.surfaces) if (ids.includes(s.id)) delete s.noComp;
  if (move && src && src.layout) for (const id of ids) delete src.layout[id];
  syncActiveComp(p);
  return c;
}


// ------------------------------------------------------------------ several synoptics (one per room…), v1.50.177
/*
 * p.syn is the open synoptic (all the synoptic code works on it). With several synoptics, p.syns lists them in order
 * [{ id, name, data }] and p.synActive names the open one; its entry keeps data: null (its content is p.syn). Switching
 * stores p.syn into its entry and takes the other out. Device definitions embedded in the project (defs) and model
 * pictures (imgs) are shared: the open synoptic carries the union. A single synoptic keeps p.syns empty.
 */
export const synsOf = (p) => (Array.isArray(p.syns) && p.syns.length > 1 ? p.syns : null);
export const activeSyn = (p) => { const l = synsOf(p); return l ? l.find((e) => e.id === p.synActive) || l[0] : null; };
export function ensureSyns(p, name = 'Synoptique 1') {
  if (synsOf(p)) { if (!p.syns.some((e) => e.id === p.synActive)) p.synActive = p.syns[0].id; return; }
  p.syns = [{ id: uid('syn'), name: p.synName || name, data: null }];   // v1.50.324: the name given to the single synoptic
  p.synActive = p.syns[0].id;
}
const mergeDefs = (a = [], b = []) => { const m = new Map(); for (const d of [...a, ...b]) if (d && d.id) m.set(d.id, d); return [...m.values()]; };
export function switchSyn(p, id) {
  const l = synsOf(p); if (!l || id === p.synActive) return false;
  const n = l.find((e) => e.id === id), cur = activeSyn(p); if (!n || !n.data) return false;
  const next = newSyn(n.data);
  next.defs = mergeDefs(p.syn.defs, next.defs);
  next.imgs = { ...(p.syn.imgs || {}), ...(next.imgs || {}) };
  cur.data = p.syn; n.data = null;
  p.syn = next; p.synActive = id;
  return true;
}
/** Each synoptic's content ({ entry, syn, active }), in order; a single synoptic gives one item with entry null. */
export function synSheets(p) {
  const l = synsOf(p); if (!l) return [{ entry: null, syn: p.syn, active: true }];
  return l.map((e) => (e.id === p.synActive ? { entry: e, syn: p.syn, active: true } : { entry: e, syn: e.data || newSyn(), active: false }));
}
/** Devices of every synoptic (racks hold devices of all the rooms). */
export const allSynDevices = (p) => synSheets(p).flatMap((x) => x.syn.devices).filter((d) => !d.ext);   // v1.50.362: external points are not equipment
/** The synoptic (content) that holds a device, or null. */
export const synOfDevice = (p, devUid) => { const x = synSheets(p).find((y) => y.syn.devices.some((d) => d.uid === devUid)); return x ? x.syn : null; };
/** A copy of a synoptic content with new ids for devices, links, zones, blocks and bundles (racks never point at the copy). */
function remapSyn(data) {
  const c = cloneJ(data), map = new Map(), nid = (old, pre) => { const v = pre + Math.random().toString(36).slice(2, 9); map.set(old, v); return v; };
  for (const d of c.devices) d.uid = nid(d.uid, 'sd_');
  for (const l of c.links) { l.uid = nid(l.uid, 'sl_'); for (const k of ['from', 'to']) if (l[k] && map.has(l[k].dev)) l[k] = { ...l[k], dev: map.get(l[k].dev) }; }
  for (const z of c.groups || []) { z.uid = nid(z.uid, 'sz_'); z.devs = (z.devs || []).map((x) => map.get(x) || x); }
  for (const z of c.groups || []) if (z.parent) { if (map.has(z.parent)) z.parent = map.get(z.parent); else delete z.parent; }   // v1.50.343: nested groups
  for (const b of c.texts || []) b.uid = nid(b.uid, 'sb_');
  delete c.variants; delete c.varBaseName;                         // v1.50.342: a copy starts from the version it was made from, alone
  for (const z of c.groups || []) if (Array.isArray(z.texts)) z.texts = z.texts.map((x) => map.get(x) || x);   // v1.50.339: blocks of a zone
  for (const b of c.bundles || []) { b.uid = nid(b.uid, 'sg_'); b.links = (b.links || []).map((x) => map.get(x) || x); }
  // v1.50.337: the layouts kept per view follow the new ids
  if (c.viewGeo) for (const g of Object.values(c.viewGeo)) for (const k of ['devices', 'links', 'bundles', 'groups', 'texts']) if (g && g[k]) g[k] = Object.fromEntries(Object.entries(g[k]).map(([u, v]) => [map.get(u) || u, v]));
  return c;
}
/** New synoptic (empty, or a copy of the open one), placed after the open one and opened. Returns its entry. */
export function addSyn(p, { name, duplicate = false, firstName } = {}) {
  ensureSyns(p, firstName);
  const i = p.syns.findIndex((e) => e.id === p.synActive);
  const data = duplicate ? remapSyn(p.syn) : newSyn({ opts: cloneJ(p.syn.opts), layers: cloneJ(p.syn.layers), defs: [], meta: { ...p.syn.meta, title: '' } });
  const e = { id: uid('syn'), name: name || `Synoptique ${p.syns.length + 1}`, data };
  p.syns.splice(i + 1, 0, e);
  switchSyn(p, e.id);
  return e;
}
/** Deletes a synoptic: its devices leave the racks too. Back to a single synoptic when one is left. */
export function deleteSyn(p, id) {
  const l = synsOf(p); if (!l) return false;
  const e = l.find((x) => x.id === id); if (!e) return false;
  if (id === p.synActive) switchSyn(p, l[(l.indexOf(e) + 1) % l.length].id);
  const gone = new Set((e.data ? e.data.devices : []).map((d) => d.uid));
  for (const r of p.racks || []) {
    r.items = r.items.filter((it) => !gone.has(it.dev));
    for (const it of r.items) if (it.load) it.load = it.load.filter((x) => !gone.has(x.dev));
    if (r.load) r.load = r.load.filter((x) => !gone.has(x.dev));
  }
  if (e.data) p.syn.defs = mergeDefs(e.data.defs, p.syn.defs);
  p.syns = l.filter((x) => x.id !== id);
  if (Array.isArray(p.xlinks)) { p.xlinks = p.xlinks.filter((x) => x.a.sheet !== id && x.b.sheet !== id); if (!p.xlinks.length) delete p.xlinks; }   // v1.50.343: renvois of that synoptic
  if (p.syns.length === 1) { p.synName = p.syns[0].name; p.syns = []; delete p.synActive; delete p.xlinks; }   // v1.50.324: keeps its name (v1.50.343: no other synoptic to point at)
  return true;
}
/** Moves a synoptic up / down in the list. */
export function moveSyn(p, id, dir) {
  const l = synsOf(p); if (!l) return false;
  const i = l.findIndex((e) => e.id === id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return false;
  [l[i], l[j]] = [l[j], l[i]]; return true;
}


/* ---------------------------------------------------------------- v1.50.199 — signal calculator
 * Pixel clock of a video signal (CVT reduced blanking v1 / v2, or the CTA timing of the standard formats), what each
 * input connector can carry, and which LED processors take it (inputs, max width / height, load capacity). */
export const VIDEO_CONNS = [
  // kind: tmds = clock limit (MHz, × 1.25 in 10 bit / 1.5 in 12 bit, 4:2:2 at no extra cost); bw = data rate (Gbit/s after
  // encoding, bits per pixel × clock); sdi = standard raster (active pixels per second, width / height / fps limits)
  { id: 'dvi', label: 'DVI single link', kind: 'tmds', mhz: 165, bits: [8] },
  { id: 'dvidl', label: 'DVI dual link', kind: 'tmds', mhz: 330, bits: [8] },
  { id: 'hdmi14', label: 'HDMI 1.3 / 1.4', kind: 'tmds', mhz: 340, bits: [8, 10, 12] },
  { id: 'hdmi20', label: 'HDMI 2.0', kind: 'tmds', mhz: 600, bits: [8, 10, 12] },
  { id: 'hdmi21', label: 'HDMI 2.1 (FRL 48G, sans DSC)', kind: 'bw', gbps: 42.67, bits: [8, 10, 12] },
  { id: 'dp11', label: 'DisplayPort 1.1 (HBR)', kind: 'bw', gbps: 8.64, bits: [8, 10, 12] },
  { id: 'dp12', label: 'DisplayPort 1.2 (HBR2)', kind: 'bw', gbps: 17.28, bits: [8, 10, 12] },
  { id: 'dp14', label: 'DisplayPort 1.4 (HBR3, sans DSC)', kind: 'bw', gbps: 25.92, bits: [8, 10, 12] },
  { id: 'sdi3g', label: '3G-SDI', kind: 'sdi', w: 2048, h: 1080, fps: 60, pps: 1920 * 1080 * 60 },
  { id: 'sdi6g', label: '6G-SDI', kind: 'sdi', w: 4096, h: 2160, fps: 30, pps: 4096 * 2160 * 30 },
  { id: 'sdi12g', label: '12G-SDI', kind: 'sdi', w: 4096, h: 2160, fps: 60, pps: 4096 * 2160 * 60 }
];
const CONN_RX = [[/hdmi\s*2\.1/i, 'hdmi21'], [/hdmi\s*2(\.0)?\b/i, 'hdmi20'], [/hdmi/i, 'hdmi14'], [/dp\s*1\.4|displayport\s*1\.4/i, 'dp14'], [/dp\s*1\.2|displayport\s*1\.2/i, 'dp12'], [/dp|displayport/i, 'dp11'],
  [/12g/i, 'sdi12g'], [/6g/i, 'sdi6g'], [/3g|sdi/i, 'sdi3g'], [/dvi[-\s]*(d)?l|dual/i, 'dvidl'], [/dvi/i, 'dvi']];
/** « HDMI 2.0×3; DP 1.2 | HDMI 2.1 » -> [[{ id, n, label }], …] : one list per input card option (« | »). */
export function parseInputs(txt) {
  if (!txt) return [];
  return String(txt).split('|').map((opt) => opt.split(/[;,+]/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = x.match(/[×x*]\s*(\d+)\s*$/), n = m ? +m[1] : 1, name = m ? x.slice(0, m.index).trim() : x;
    const hit = CONN_RX.find(([rx]) => rx.test(name));
    return { id: hit ? hit[1] : null, n, label: name };
  })).filter((o) => o.length);
}
/** Timing of a signal: { hTot, vTot, clock (MHz), std } — CVT-RB (v1: 160 px of horizontal blanking, v2: 80), vertical
 *  blanking ≥ 460 µs; 'cta' = the CTA-861 timing of 1920 × 1080 / 3840 / 4096 × 2160 (else CVT-RB). */
export function videoTiming(w, h, fps, mode = 'rb') {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h)); fps = Math.max(1, +fps || 60);
  if (mode === 'cta') {
    const std = [[1920, 1080, 2200, 1125], [1280, 720, 1650, 750], [3840, 2160, 4400, 2250], [4096, 2160, 4400, 2250]].find(([a, b]) => a === w && b === h);
    if (std && [23.98, 24, 25, 29.97, 30, 50, 59.94, 60].some((f) => Math.abs(f - fps) < 0.02)) {
      let [, , ht, vt] = std;
      if (Math.abs(fps - 25) < 0.02 || Math.abs(fps - 50) < 0.02) ht = w === 1920 ? 2640 : w === 1280 ? 1980 : 5280;
      if (fps < 31 && w === 1920) ht = Math.abs(fps - 25) < 0.02 ? 2640 : Math.abs(fps - 24) < 0.03 || Math.abs(fps - 23.98) < 0.03 ? 2750 : 2200;
      return { hTot: ht, vTot: vt, clock: ht * vt * fps / 1e6, std: true };
    }
    mode = 'rb';
  }
  const hb = mode === 'rb2' ? 80 : 160, minV = mode === 'rb2' ? 15 : 14;
  const hPeriod = (1 / fps - 460e-6) / h;                       // seconds per line, before the blanking lines
  const vbi = Math.max(minV, Math.ceil(460e-6 / Math.max(1e-9, hPeriod)));
  const hTot = w + hb, vTot = h + vbi;
  let clock = hTot * vTot * fps / 1e6;
  clock = mode === 'rb2' ? Math.ceil(clock * 1000) / 1000 : Math.ceil(clock * 4) / 4;
  return { hTot, vTot, clock, std: false };
}
/** Can this connector carry W × H at fps / bit depth? { ok, sub (4:2:2 needed), why } */
export function connFits(c, w, h, fps, bits, tm) {
  if (c.kind === 'sdi') {
    if (w > c.w || h > c.h) return { ok: false, why: 'size' };
    if (fps > c.fps + 0.05) return { ok: false, why: 'fps' };
    if (w * h * fps > c.pps * 1.001) return { ok: false, why: 'rate' };
    return { ok: true, sub: true, sdi: true };
  }
  if (!c.bits.includes(bits)) return { ok: false, why: 'bits' };
  if (c.kind === 'tmds') {
    const k = bits === 10 ? 1.25 : bits === 12 ? 1.5 : 1;
    if (tm.clock * k <= c.mhz) return { ok: true };
    if (c.id !== 'dvi' && c.id !== 'dvidl' && tm.clock <= c.mhz && bits > 8) return { ok: true, sub: true };   // 4:2:2 carries 10 / 12 bit at the 8-bit clock
    return { ok: false, why: 'clock' };
  }
  const rate = tm.clock * 3 * bits / 1000;                       // Gbit/s, RGB 4:4:4
  if (rate <= c.gbps) return { ok: true, rate };
  if (rate * 2 / 3 <= c.gbps) return { ok: true, sub: true, rate };
  return { ok: false, why: 'rate', rate };
}
/** Processors that take the signal: inputs (if known), max width / height (if known), units by load capacity. */
export function procAdvice(w, h, fps, bits, tm, refs = PROC_REFS) {
  const px = w * h, out = [];
  for (const r of refs) {
    const fam = PROCESSORS[r.family] || PROCESSORS.Generic;
    const f = (portCapacity({ type: r.family, fps, bitDepth: bits }).px || 1) / Math.max(1, portCapacity({ type: r.family, fps: 60, bitDepth: 8 }).px || 1);
    const cap = r.maxPx > 0 ? r.maxPx * f : 0;
    const units = cap ? Math.ceil(px / cap) : null;
    const portPx = portCapacity({ type: r.family, fps, bitDepth: bits }).px, ports = Math.ceil(px / Math.max(1, portPx));
    const totalPorts = Math.max(r.eth || 0, (r.fibre && r.fibre.ports) || 0);
    const opts = parseInputs(r.inputs);
    let fit = null;
    if (opts.length) {
      fit = [];
      for (const opt of opts) for (const i of opt) { const c = VIDEO_CONNS.find((x) => x.id === i.id); if (!c) continue; const ok = connFits(c, w, h, fps, bits, tm); if (ok.ok && !fit.some((x) => x.c.id === c.id)) fit.push({ c, ...ok, n: i.n }); }
    }
    const sizeOk = !(r.maxW && w > r.maxW) && !(r.maxH && h > r.maxH);
    out.push({ r, units, cap: Math.round(cap), ports, portPx, totalPorts, fit, sizeOk, known: opts.length > 0, fam: fam.label });
  }
  const score = (o) => (o.units == null ? 9 : o.units > 1 ? 3 + o.units : 0) + (o.known ? (o.fit.length && o.sizeOk ? 0 : 20) : 2) + (o.ports > o.totalPorts ? 5 : 0);
  return out.sort((a, b) => score(a) - score(b) || (a.r.maxPx || 1e12) - (b.r.maxPx || 1e12));
}
