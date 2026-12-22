// Pixel2Pixel — screen cut from an image (v1.50.140)
// A screen (« toile ») can be cut to the shape of an image: the dark areas joined to the image border (black outside of
// a map, arcs, steps…) are cut away; black inside the picture (text, dark content) stays. Stored as runs per row in the
// pixels of the screen at the time of the cut, scaled when the screen is resized: s.cut = { w, h, rows: [[y0, y1, [x0, x1, …]]], name, keep }.
'use strict';

/**
 * Cut from RGBA pixels (w × h). Dark = luminance ≤ thr (or alpha ≤ 16). Flood from the border over dark pixels.
 * Returns { w, h, rows, keep } or null when nothing (or everything) is cut.
 */
export function cutFromPixels(data, w, h, thr = 24) {
  const n = w * h, out = new Uint8Array(n);                       // 1 = cut away
  const dark = (i) => { const a = data[i * 4 + 3]; if (a <= 16) return true; return 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2] <= thr; };
  const st = new Int32Array(n); let sp = 0;
  const push = (i) => { if (!out[i] && dark(i)) { out[i] = 1; st[sp++] = i; } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (sp) {
    const i = st[--sp], x = i % w;
    if (x > 0) push(i - 1); if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w); if (i < n - w) push(i + w);
  }
  close(out, w, h, Math.max(2, Math.round(Math.max(w, h) / 1500)));  // thin light lines (grid) crossing the black: cut too
  let kept = 0;
  const rows = [];
  let prev = null;
  for (let y = 0; y < h; y++) {
    const runs = []; let x = 0;
    while (x < w) {
      while (x < w && out[y * w + x]) x++;
      if (x >= w) break;
      const x0 = x; while (x < w && !out[y * w + x]) x++;
      runs.push(x0, x); kept += x - x0;
    }
    const key = runs.join(',');
    if (prev && prev.key === key) prev.r[1] = y + 1;
    else { prev = { key, r: [y, y + 1, runs] }; rows.push(prev.r); }
  }
  if (!kept || kept === n) return null;
  return { w, h, rows, keep: kept / n };
}

/** Morphological closing of the cut area (dilate then erode, square of side 2r+1): fills gaps thinner than 2r. */
function close(m, w, h, r) {
  const a = new Uint8Array(m.length);
  const pass = (src, dst, grow) => {                     // separable max (grow) / min filter, rows then columns
    const tmp = new Uint8Array(src.length);
    for (let y = 0; y < h; y++) { const o = y * w; let c = 0; for (let x = -r; x < w + r; x++) { const xa = x + r, xb = x - r - 1; if (xa < w && xa >= 0) c += grow ? src[o + xa] : 1 - src[o + xa]; else if (!grow && xa >= w) c += 0; if (xb >= 0 && xb < w) c -= grow ? src[o + xb] : 1 - src[o + xb]; if (x >= 0 && x < w) tmp[o + x] = grow ? (c > 0 ? 1 : 0) : (c > 0 ? 0 : 1); } }
    for (let x = 0; x < w; x++) { let c = 0; for (let y = -r; y < h + r; y++) { const ya = y + r, yb = y - r - 1; if (ya < h && ya >= 0) c += grow ? tmp[ya * w + x] : 1 - tmp[ya * w + x]; if (yb >= 0 && yb < h) c -= grow ? tmp[yb * w + x] : 1 - tmp[yb * w + x]; if (y >= 0 && y < h) dst[y * w + x] = grow ? (c > 0 ? 1 : 0) : (c > 0 ? 0 : 1); } }
  };
  pass(m, a, true); pass(a, m, false);
}
const CACHE = new WeakMap();
/** Mask of a cut screen, W × H (white = kept, transparent = cut). Cached per cut object and size. */
export function cutMaskCanvas(cut, W, H) {
  if (!cut || !cut.rows) return null;
  W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
  const c0 = CACHE.get(cut);
  if (c0 && c0.width === W && c0.height === H) return c0;
  const cv = typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const x = cv.getContext('2d'), kx = W / cut.w, ky = H / cut.h;
  x.fillStyle = '#fff';
  for (const [y0, y1, runs] of cut.rows) for (let i = 0; i < runs.length; i += 2) {
    const ax = Math.round(runs[i] * kx), bx = Math.round(runs[i + 1] * kx), ay = Math.round(y0 * ky), by = Math.round(y1 * ky);
    if (bx > ax && by > ay) x.fillRect(ax, ay, bx - ax, by - ay);
  }
  CACHE.set(cut, cv);
  return cv;
}
/** Share of the screen kept (0…1). */
export const cutKeep = (cut) => (cut && cut.keep) || 1;
