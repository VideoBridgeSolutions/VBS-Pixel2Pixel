// Pixel2Pixel — render engine (shared by editor + live output windows)
//
// Pipeline (Resolume-coherent):
//   Surface (LED screen, own pixel space) --pattern--> cached bitmap
//   Slice = src rect of a surface  -> placed on an Output (= Resolume Screen) with rotation/flip
//   Composition view = every surface at its Input Selection position.
//
// sliceSource() is the single place that decides where a slice's pixels come from.
// Today: the generated test pattern. Later (NDI input): a frame of the composition,
// sampled at the slice Input Selection — no change needed in the compositor.

import { cutMaskCanvas } from './cutmask.js';
import {
  tileInfo, surfacePalette, sliceDims, getSurface, slicesOfOutput, slicesOfSurface, sliceName, PROJ_PATTERNS,
  mix, shade, hueShift, rgba, clamp, toNum, physicalSize, formatFooter,
  dataChain, powerChain, frameOf, portLabels, portProcColor, PORT_COLORS, effStyle, portHeadroom, circuitStarts, circuitNumbers, circuitPhase, circuitMultiTag, chainGraph,
  COMP_PATTERNS, formatSurfaceText, jointLabelName, jointCabGrid, jointSiblings, liveSourceOf, surfaceMeters, gradExtent, gradGeometry, gradT, gradColor, gradStops, gradLineStops, surfaceToComp, compScale, compSize, slotLogo, COLOR_PRESETS, hexToRgb, CAB_SHAPES
} from './model.js';

const MAX_SIDE = 16384;
const M_clamp = (v, a, b) => Math.max(a, Math.min(b, v));
import { surfaceWorld } from './geometry.js';
import { drawFx, FX_TYPES, FX_EGGS, FX_SCREEN_ONLY } from './animfx.js';
const MAX_AREA = 120e6;

/** Piece of a screen split by « Séparer en écran indépendant »: the test pattern continues over the original screen. */
// ---------- v1.60.1: Éducation licence — every exported or live picture carries a watermark (never the editing views)
let WM_TEXT = '';
export function setWatermark(text) { WM_TEXT = text ? String(text) : ''; }
export const watermarkText = () => WM_TEXT;
/** Tiled diagonal mention over a w × h picture (pixels of the context's current transform). */
export function drawWatermark(ctx, w, h, text = WM_TEXT) {
  if (!text || !(w > 0 && h > 0)) return;
  ctx.save();
  const fs = Math.max(12, Math.round(Math.min(w, h) / 16));
  ctx.font = `700 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(text).width + fs * 3, step = fs * 4.2;
  ctx.translate(w / 2, h / 2); ctx.rotate(-Math.PI / 7);
  const R = Math.hypot(w, h) / 2 + tw;
  ctx.lineWidth = Math.max(1, fs / 10); ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.fillStyle = 'rgba(255,255,255,0.24)';
  let row = 0;
  for (let y = -R; y <= R; y += step, row++) for (let x = -R + (row % 2) * tw / 2; x <= R; x += tw) { ctx.strokeText(text, x, y); ctx.fillText(text, x, y); }
  ctx.restore();
  ctx.save();                                                     // and once, plainly, in a corner
  const f2 = Math.max(11, Math.round(fs * 0.55)); ctx.font = `700 ${f2}px system-ui, sans-serif`;
  const t2 = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(0,0,0,0.62)'; ctx.fillRect(w - t2 - f2 * 1.4, h - f2 * 2, t2 + f2 * 1.4, f2 * 2);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(text, w - t2 - f2 * 0.7, h - f2);
  ctx.restore();
}
export function jointOf(s, p) {
  const j = s && s.joint;
  if (!j || j.on === false || !(j.w > 0) || !(j.h > 0)) return null;
  return { ox: +j.x || 0, oy: +j.y || 0, W0: +j.w, H0: +j.h, name: p ? jointLabelName(p, s) : j.name || s.name };
}

export function compBox(s) {
  const r = ((s.comp.rot % 360) + 360) % 360;
  const swap = r === 90 || r === 270;
  const c = compSize(s);                      // v1.50.316: composition px (real proportions for non-square LED pixels)
  return { x: s.comp.x, y: s.comp.y, w: swap ? c.h : c.w, h: swap ? c.w : c.h, rot: r };
}
/**
 * v1.50.316: the screen as drawn in the COMPOSITION — same screen at its composition size (square pixels), cabinets,
 * joint and panel scaled with it, so its pattern, circle, grid and label are drawn natively there (no stretched text).
 * _led keeps the LED resolution for the label. The screen itself when its pixels are square.
 */
export function compProxy(s) {
  const { sx, sy } = compScale(s);
  if (sx === 1 && sy === 1) return s;
  const c = compSize(s), t = s.tile || {};
  const q = { ...s, w: c.w, h: c.h, _led: { w: s.w, h: s.h }, _cacheId: s.id + '#comp', comp: { ...s.comp, sx: 1, sy: 1 } };
  if (t.mode !== 'count' && t.mode !== 'none') q.tile = { ...t, tw: (+t.tw || 128) * sx, th: (+t.th || 128) * sy };
  if (s.panel) q.panel = { ...s.panel, pxW: s.panel.pxW * sx, pxH: s.panel.pxH * sy };
  if (s.joint) q.joint = { ...s.joint, x: (+s.joint.x || 0) * sx, y: (+s.joint.y || 0) * sy, w: (+s.joint.w || s.w) * sx, h: (+s.joint.h || s.h) * sy };
  return q;
}

/**
 * « Image de la composition » pattern (v1.50.143): the app's test image, in composition pixels ({ img, w, h } or null),
 * and a key that changes with it. The screen shows the part of the image under its place in the composition.
 */
export const COMP_IMAGE = { get: null, key: null };
function drawCompImage(ctx, s, p) {
  const f = COMP_IMAGE.get ? COMP_IMAGE.get(p) : null; if (!f || !f.img) return false;
  const c = p.composition, b = compBox(s), sx = f.w / c.w, sy = f.h / c.h;
  ctx.save();
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s.w, s.h);
  const cs = compScale(s);
  ctx.translate(s.w / 2, s.h / 2); ctx.scale(1 / cs.sx, 1 / cs.sy); if (s.comp.flip) ctx.scale(-1, 1); ctx.rotate(-b.rot * Math.PI / 180); ctx.translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
  ctx.imageSmoothingEnabled = !(sx === 1 && sy === 1 && cs.sx === 1 && cs.sy === 1);
  ctx.drawImage(f.img, 0, 0, f.w, f.h, 0, 0, c.w, c.h);
  ctx.restore();
  return true;
}

export class Renderer {
  constructor(onAssetReady) {
    this.cache = new Map();      // surfaceId -> { key, canvas, k }
    this.logos = new Map();      // logo id -> { src, img, mono }
    this.liveProvider = null;    // key ('ndi:…' | 'dev:…') -> { img, w, h } | null — live inputs shown in 2D (editor / live outputs only)
    this.logoVer = 0;
    this.onAssetReady = onAssetReady || (() => {});
  }

  // ------------------------------------------------------------ assets (logo library)
  /** logos: [{ id, data }] — images decoded once, re-decoded only when their data changes. */
  syncLogos(logos) {
    const seen = new Set();
    for (const l of logos || []) {
      if (!l || !l.id || !l.data) continue;
      seen.add(l.id);
      const cur = this.logos.get(l.id);
      if (cur && cur.src === l.data) continue;
      const e = { src: l.data, img: null, mono: null };
      this.logos.set(l.id, e);
      const img = new Image();
      img.onload = () => { if (this.logos.get(l.id) === e) { e.img = img; this.logoVer++; this.onAssetReady(); } };
      img.src = l.data;
    }
    for (const id of [...this.logos.keys()]) if (!seen.has(id)) { this.logos.delete(id); this.logoVer++; }
  }
  /** Decoded image of a logo slot (mono = white silhouette, for sober looks). */
  slotImage(p, slot) {
    const l = slotLogo(p, slot);
    const e = l && this.logos.get(l.id);
    if (!e || !e.img) return null;
    if (!slot.mono) return e.img;
    if (!e.mono) {
      const c = document.createElement('canvas');
      c.width = e.img.naturalWidth || 512; c.height = e.img.naturalHeight || 512;
      const x = c.getContext('2d');
      x.drawImage(e.img, 0, 0, c.width, c.height);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, c.width, c.height);
      c.naturalWidth = c.width; c.naturalHeight = c.height;
      e.mono = c;
    }
    return e.mono;
  }
  logoById(p, id) { return this.slotImage(p, { logo: id || '' }); }
  /** Rectangle of the extra free logo of an output (output px), null when hidden / not loaded / locked (Free). */
  outLogoRect(p, out) {
    if (!out || !out.logo || !out.logo.show || this.brandLock) return null;
    const img = this.logoById(p, out.logo.id);
    if (!img) return null;
    const w = Math.max(1, toNum(out.logo.w, 400));
    return { x: toNum(out.logo.x, 0), y: toNum(out.logo.y, 0), w, h: w * img.naturalHeight / img.naturalWidth };
  }
  /** Pixel2Pixel logo (output footer default; the only one allowed in Free). */
  appLogo() {
    if (!this._appLogo) {
      const img = new Image();
      img.onload = () => { this._appLogoReady = true; this.onAssetReady(); };
      img.src = globalThis.__P2P_ASSET_LOGO || new URL('../assets/logo-256.png', import.meta.url).href;   // standalone presentation: inlined
      this._appLogo = img;
    }
    return this._appLogoReady ? this._appLogo : null;
  }
  /** Output footer: logo left of the text, the block in a corner (st.footerCorner = tl | tr | bl | br).
   *  brandLock (Free): Pixel2Pixel logo, always shown, even with the text off. */
  drawFooter(ctx, p, out, st) {
    const lock = !!this.brandLock;
    const f = out.footer || {};
    const id = f.logoId ?? st.footerLogoId ?? '@app';
    const img = (lock || (f.logo ?? st.footerLogo) !== false) ? (lock || !id || id === '@app' ? this.appLogo() : (this.logoById(p, id) || this.appLogo())) : null;
    const text = st.footer ? formatFooter(st.footerTemplate, p, out) : '';
    if (!text && !img) return;
    const fs = Math.max(10, out.h * 0.0115 * (st.footerScale || 1));
    ctx.font = `${fs}px ${fontStack(st.fontFamily)}`;
    const tw = text ? ctx.measureText(text).width : 0;
    const lh = img ? fs * 2 : 0;
    const lw = img ? lh * (img.naturalWidth || 1) / (img.naturalHeight || 1) : 0;
    const gap = img && text ? fs * 0.6 : 0;
    const bw = lw + gap + tw, bh = Math.max(lh, fs);
    const cr = f.corner ?? st.footerCorner;
    const c = /^(t|b)(l|r)$/.test(cr || '') ? cr : 'br';
    const mx = fs * 1.2, my = fs * 0.9;
    const x0 = c[1] === 'l' ? mx : out.w - mx - bw;
    const y0 = c[0] === 't' ? my : out.h - my - bh;
    if (img) { const sm = ctx.imageSmoothingEnabled; ctx.imageSmoothingEnabled = true; ctx.drawImage(img, x0, y0 + (bh - lh) / 2, lw, lh); ctx.imageSmoothingEnabled = sm; }
    if (text) {
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = st.footerColor || '#fff';
      ctx.fillText(text, x0 + lw + gap, y0 + bh / 2);
    }
  }

  /** Live picture of a screen, when its source is a live input and the project shows inputs in 2D. */
  liveOf(p, s, opts) {
    if (!opts || !opts.live || !this.liveProvider) return null;
    const v = p.stage && p.stage.video;
    if (v && v.show2d === false) return null;
    const l = liveSourceOf(p, s);
    if (!l) return null;
    const src = this.liveProvider(l.key);
    return src ? { ...src, mode: l.mode, feed: l.feed || null } : null;
  }
  /** Draw a live picture in surface space (0..w, 0..h): own source stretched, or the screen's Input Selection of the composition input. */
  drawLiveInSurface(ctx, p, s, lv) {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (lv.mode === 'full') ctx.drawImage(lv.img, 0, 0, s.w, s.h);
    else if (lv.mode === 'feed' && lv.feed) {         // feed mapping (v1.50.159): the zone of the media, scaled onto the screen
      const f = lv.feed, r = ((f.rot % 360) + 360) % 360, sw = r === 90 || r === 270;
      const bw = sw ? s.h : s.w, bh = sw ? s.w : s.h;
      const iw = lv.img.videoWidth || lv.img.naturalWidth || lv.img.width || f.mw, ih = lv.img.videoHeight || lv.img.naturalHeight || lv.img.height || f.mh;
      ctx.translate(s.w / 2, s.h / 2);
      if (f.flip) ctx.scale(-1, 1);
      ctx.rotate(-r * Math.PI / 180);
      ctx.scale(bw / f.w, bh / f.h);
      ctx.translate(-(f.x + f.w / 2), -(f.y + f.h / 2));
      ctx.drawImage(lv.img, 0, 0, iw, ih, 0, 0, f.mw, f.mh);     // a proxy is smaller than the media: drawn at the media's size
    } else {
      const r = ((s.comp.rot % 360) + 360) % 360, sw = r === 90 || r === 270;
      const cs = compScale(s), cz = compSize(s);
      const bw = sw ? cz.h : cz.w, bh = sw ? cz.w : cz.h;
      ctx.translate(s.w / 2, s.h / 2);
      ctx.scale(1 / cs.sx, 1 / cs.sy);              // v1.50.316: composition px -> LED px (squashed for open cabinets)
      if (s.comp.flip) ctx.scale(-1, 1);
      ctx.rotate(-r * Math.PI / 180);
      ctx.translate(-(s.comp.x + bw / 2), -(s.comp.y + bh / 2));
      ctx.drawImage(lv.img, 0, 0, p.composition.w, p.composition.h);
    }
    ctx.restore();
  }

  invalidate(id) { if (id) this.cache.delete(id); else this.cache.clear(); }

  // ------------------------------------------------------------ surface bitmap
  surfaceBitmap(p, s) {
    const st = effStyle(p, s);
    const styleKey = { ...st, anim: null, info: null, infoScale: null, infoColor: null, infoBg: null, footer: null, footerTemplate: null, footerScale: null, footerColor: null, footerCorner: null, footerLogo: null, footerLogoId: null };
    const chainKey = (st.cabling || st.powerPath || st.numbering === 'port') ? [s.data, s.power, p.processor, p.power, p.cabling, portLabels(p, s), st.powerPath ? circuitNumbers(p, s).map((x) => x.n) : 0] : null;
    const compKey = COMP_PATTERNS.includes(s.pattern) ? [p.gradient, s.comp, gradExtent(p)] : null;
    const projKey = PROJ_PATTERNS.includes(s.pattern) ? projZonesKey(p, s) : s.pattern === 'compimg' ? [COMP_IMAGE.key ? COMP_IMAGE.key(p) : '', p.composition.w, p.composition.h, s.comp] : null;   // projector rasters / blends drawn on the pattern
    const key = JSON.stringify([s.name, s.w, s.h, s.tile, s.pitch, s.pattern, s.colors, s.virtual, s.shapes || null, s.joint || null, s.joint ? jointSiblings(p, s).map((x) => [x.name, x.w, x.h, x.tile, x.joint]) : null, { ...styleKey, logoSlots: null }, chainKey, compKey, projKey, s.cut ? [s.cut.w, s.cut.h, s.cut.rows.length, s.cut.name, s.cut.at] : null]);
    const cid = s._cacheId || s.id;               // v1.50.316: the composition copy of a screen has its own bitmap
    const hit = this.cache.get(cid);
    if (hit && hit.key === key) return hit;

    const k = Math.min(1, MAX_SIDE / Math.max(s.w, s.h), Math.sqrt(MAX_AREA / (s.w * s.h)));
    const cw = Math.max(1, Math.round(s.w * k)), ch = Math.max(1, Math.round(s.h * k));
    const canvas = (hit && hit.canvas.width === cw && hit.canvas.height === ch) ? hit.canvas : document.createElement('canvas');
    canvas.width = cw; canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(k, 0, 0, k, 0, 0);
    drawSurface(ctx, s, st, null, p);
    if (s.cut) {                                                       // screen cut to the shape of an image: outside = nothing
      const mk = cutMaskCanvas(s.cut, cw, ch);
      if (mk) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(mk, 0, 0); ctx.globalCompositeOperation = 'source-over'; }
    }
    const entry = { key, canvas, k };
    this.cache.set(cid, entry);
    return entry;
  }

  /** Where the pixels of a slice come from. */
  sliceSource(p, sl) {
    const s = getSurface(p, sl.surfaceId);
    if (!s) return null;
    const bm = this.surfaceBitmap(p, s);
    return { surface: s, img: bm.canvas, k: bm.k, sx: sl.src.x, sy: sl.src.y, sw: sl.src.w, sh: sl.src.h };
  }

  // ------------------------------------------------------------ output (Resolume Screen)
  drawOutput(ctx, p, out, opts = {}) {
    const t = opts.time ?? performance.now() / 1000;
    const st = p.style;
    ctx.save();
    ctx.imageSmoothingEnabled = !!opts.smooth;
    ctx.fillStyle = out.bg || '#000';
    ctx.fillRect(0, 0, out.w, out.h);

    const slices = slicesOfOutput(p, out.id);
    for (const sl of slices) {
      const src = this.sliceSource(p, sl);
      if (!src || src.surface.visible === false) continue;
      const ss = effStyle(p, src.surface);
      const d = sliceDims(sl);
      ctx.save();
      ctx.translate(sl.x + d.dw / 2, sl.y + d.dh / 2);
      ctx.rotate((sl.rot || 0) * Math.PI / 180);
      if (sl.flip) ctx.scale(-1, 1);
      ctx.scale(d.ow / src.sw, d.oh / src.sh);                 // scaled slice (output size ≠ input selection)
      ctx.beginPath(); ctx.rect(-src.sw / 2, -src.sh / 2, src.sw, src.sh); ctx.clip();
      const lv = this.liveOf(p, src.surface, opts);
      // v1.50.307 mediaOnly (export of a programme): the media alone — black where a screen gets nothing, no pattern / labels
      if (opts.mediaOnly && !lv) { ctx.restore(); continue; }
      if (!lv) ctx.drawImage(src.img, src.sx * src.k, src.sy * src.k, src.sw * src.k, src.sh * src.k, -src.sw / 2, -src.sh / 2, src.sw, src.sh);
      // surface space, origin at the surface (0,0)
      ctx.translate(-src.sw / 2 - src.sx, -src.sh / 2 - src.sy);
      if (lv) this.drawLiveInSurface(ctx, p, src.surface, lv);
      const box = ss.labelPerSlice ? { x: src.sx, y: src.sy, w: src.sw, h: src.sh } : { x: 0, y: 0, w: src.surface.w, h: src.surface.h };
      if (!opts.mediaOnly && (!lv || (p.stage.video && p.stage.video.overlay))) this.decorate(ctx, src.surface, ss, box, t, p);
      const bmode = opts.mediaOnly ? 'off' : opts.blend || (opts.live ? (st.blendView || 'zones') : 'off');
      if (bmode !== 'off' && sl.blend && (sl.blend.l || sl.blend.r || sl.blend.t || sl.blend.b)) drawBlend(ctx, sl.blend, src.sx, src.sy, src.sw, src.sh, bmode);
      ctx.restore();
    }

    if (st.info && !opts.mediaOnly) {
      for (const sl of slices) {
        const s = getSurface(p, sl.surfaceId);
        if (!s || s.visible === false) continue;
        drawInfo(ctx, sl, sliceName(p, sl), st);
      }
    }

    const outLogo = out.logo && out.logo.show && !this.brandLock && !opts.mediaOnly ? this.logoById(p, out.logo.id) : null;   // free extra logo: Pro
    if (outLogo) {
      const img = outLogo;
      const w = Math.max(1, toNum(out.logo.w, 400));
      const h = w * img.naturalHeight / img.naturalWidth;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, out.logo.x, out.logo.y, w, h);
      ctx.imageSmoothingEnabled = !!opts.smooth;
    }

    if (!opts.mediaOnly || this.brandLock) this.drawFooter(ctx, p, out, st);
    ctx.restore();
  }

  // ------------------------------------------------------------ composition (input map)
  drawComposition(ctx, p, opts = {}) {
    const t = opts.time ?? performance.now() / 1000;
    const st = p.style;
    ctx.save();
    ctx.imageSmoothingEnabled = !!opts.smooth;
    ctx.fillStyle = p.composition.bg || '#000';
    ctx.fillRect(0, 0, p.composition.w, p.composition.h);
    // composition input: whole frame dimmed, each screen shows its area at full brightness
    const vc = p.stage && p.stage.video && p.stage.video.comp;
    const compLive = vc && opts.live && this.liveProvider && p.stage.video.show2d !== false ? this.liveProvider(/^(ndi|dev|med):/.test(vc) ? vc : 'dev:' + vc) : null;
    if (compLive && !opts.mediaOnly) { ctx.save(); ctx.globalAlpha = 0.28; ctx.imageSmoothingEnabled = true; ctx.drawImage(compLive.img, 0, 0, p.composition.w, p.composition.h); ctx.restore(); }
    const overlay = !!(p.stage.video && p.stage.video.overlay);
    for (const s of p.surfaces) {
      if (s.visible === false || s.noComp || (opts.only && !opts.only.has(s.id))) continue;   // noComp: not in the active composition
      const lv = this.liveOf(p, s, opts);
      if (opts.mediaOnly && !lv) continue;
      const b = compBox(s);
      const q = compProxy(s);                      // v1.50.316: square composition pixels (open cabinets: real proportions)
      ctx.save();
      ctx.translate(b.x + b.w / 2, b.y + b.h / 2);
      ctx.rotate(b.rot * Math.PI / 180);
      if (s.comp.flip) ctx.scale(-1, 1);
      if (!lv) { const bm = this.surfaceBitmap(p, q); ctx.drawImage(bm.canvas, 0, 0, bm.canvas.width, bm.canvas.height, -q.w / 2, -q.h / 2, q.w, q.h); }
      ctx.beginPath(); ctx.rect(-q.w / 2, -q.h / 2, q.w, q.h); ctx.clip();
      ctx.translate(-q.w / 2, -q.h / 2);
      if (lv) this.drawLiveInSurface(ctx, p, q, lv);
      if (!opts.mediaOnly && (!lv || overlay)) this.decorate(ctx, q, effStyle(p, s), { x: 0, y: 0, w: q.w, h: q.h }, t, p);
      ctx.restore();
    }
    if (opts.jumpers !== false && !opts.mediaOnly) drawJumpers(ctx, p);
    ctx.restore();
  }

  /** Single surface, full size (for "export per surface"). */
  drawSurfaceFull(ctx, p, s) {
    const bm = this.surfaceBitmap(p, s);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(bm.canvas, 0, 0, bm.canvas.width, bm.canvas.height, 0, 0, s.w, s.h);
    const st = effStyle(p, s);
    this.decorate(ctx, s, { ...st, anim: { ...st.anim, enabled: false } }, { x: 0, y: 0, w: s.w, h: s.h }, 0, p);
  }

  /** The test animation alone (transparent elsewhere), in surface space: the 3D view draws it on a light overlay layer. */
  drawAnimOnly(ctx, s, st, t, p) { if (st.anim && st.anim.enabled) drawAnim(ctx, s, st, t, p); }

  /** Label + logos + animation, in surface space. box = area the label/logos are placed in. */
  decorate(ctx, s, st, box, t, p) {
    const J = jointOf(s, p);
    if (J && box && box.x === 0 && box.y === 0 && box.w === s.w && box.h === s.h) {   // split piece: label / logos / texts of the original screen
      // label per slice (default): one label per piece, with the original screen's name and the piece's size; otherwise
      // one label / logo set for the whole original screen (its size), clipped to this piece
      // sizes: a label per piece shows the piece's own size (pixels and metres); one label for the whole screen, the whole size
      const perSl = st.labelPerSlice && !s.mix;        // v1.50.208: sections of a screen with several models: one label for the whole screen
      if (!perSl) box = { x: -J.ox, y: -J.oy, w: J.W0, h: J.H0 };
      const ls = perSl ? { ...s, name: J.name } : { ...s, name: J.name, w: J.W0, h: J.H0, ...(s._led ? { _led: { w: Math.round(J.W0 * s._led.w / s.w), h: Math.round(J.H0 * s._led.h / s.h) } } : {}) };
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, s.w, s.h); ctx.clip();
      withPixelAspect(ctx, box || { x: 0, y: 0, w: s.w, h: s.h }, p ? pxAspect(p, s) : 1, (bx) => {   // v1.60.1: texts and logos round on the LED, like the circles
        drawLabel(ctx, ls, st, bx);
        if (p && Array.isArray(st.logoSlots)) for (const slot of st.logoSlots) { const img = this.slotImage(p, slot); if (img) drawLogoSlot(ctx, img, slot, bx); }
        if (Array.isArray(st.textSlots)) for (const slot of st.textSlots) drawTextSlot(ctx, formatSurfaceText(slot.text, p, ls), slot, bx, st);
      });
      ctx.restore();
      if (st.anim && st.anim.enabled) drawAnim(ctx, s, st, t, p);
      return;
    }
    withPixelAspect(ctx, box || { x: 0, y: 0, w: s.w, h: s.h }, p ? pxAspect(p, s) : 1, (bx) => {   // v1.60.1
      drawLabel(ctx, s, st, bx);
      if (p && Array.isArray(st.logoSlots)) for (const slot of st.logoSlots) {
        const img = this.slotImage(p, slot);
        if (img) drawLogoSlot(ctx, img, slot, bx);
      }
      if (Array.isArray(st.textSlots)) for (const slot of st.textSlots) drawTextSlot(ctx, formatSurfaceText(slot.text, p, s), slot, bx, st);
    });
    if (st.anim && st.anim.enabled) drawAnim(ctx, s, st, t, p);
  }
}

/** Free text zone on the 3×3 anchor grid (multi-line, shrunk to fit the box width). */
/**
 * Soft-edge zones of a slice (projector overlap). 'ramp' multiplies the content by the blend curve (gamma 2.2 corrected so
 * two overlapping ramps add up to 1 in light); 'zones' only marks the bands (editor).
 */
export function drawBlend(ctx, b, x, y, w, h, mode = 'zones') {
  const sides = [['l', x, y, b.l, h, 1, 0], ['r', x + w, y, -b.r, h, 1, 0], ['t', x, y, w, b.t, 0, 1], ['b', x, y + h, w, -b.b, 0, 1]];
  ctx.save();
  for (const [k, x0, y0, sw, sh, hx, hy] of sides) {
    const size = Math.abs(hx ? sw : sh);
    if (!(b[k] > 0) || size < 1) continue;
    const gx0 = x0, gy0 = y0, gx1 = x0 + (hx ? sw : 0), gy1 = y0 + (hy ? sh : 0);
    const rx = hx ? Math.min(x0, x0 + sw) : x0, ry = hy ? Math.min(y0, y0 + sh) : y0, rw = hx ? size : w, rh = hy ? size : h;
    if (mode === 'ramp') {
      const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1);
      for (let i = 0; i <= 10; i++) { const v = Math.round(255 * Math.pow(i / 10, 1 / 2.2)); g.addColorStop(i / 10, `rgb(${v},${v},${v})`); }
      ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh);
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(79,139,255,0.22)'; ctx.fillRect(rx, ry, rw, rh);
      const lw = Math.max(2, Math.min(w, h) / 400);
      ctx.strokeStyle = 'rgba(160,195,255,0.95)'; ctx.lineWidth = lw; ctx.setLineDash([lw * 6, lw * 4]);
      ctx.beginPath();
      if (hx) { const xi = x0 + sw; ctx.moveTo(xi, y); ctx.lineTo(xi, y + h); } else { const yi = y0 + sh; ctx.moveTo(x, yi); ctx.lineTo(x + w, yi); }
      ctx.stroke(); ctx.setLineDash([]);
      const fs = Math.max(12, Math.min(size * 0.22, h * 0.03, 64));
      ctx.font = `600 ${fs}px Arial`; ctx.fillStyle = 'rgba(220,232,255,0.95)'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.save(); ctx.translate(rx + rw / 2, ry + rh / 2); if (hx) ctx.rotate(-Math.PI / 2);
      ctx.fillText(`BLEND ${b[k]} px`, 0, 0); ctx.restore();
    }
  }
  ctx.restore();
}

export function drawTextSlot(ctx, text, slot, box, st) {
  const lines = String(text || '').split('\n').map((l) => l.trimEnd());
  if (!lines.some((l) => l.trim())) return;
  const base = Math.min(box.w, box.h);
  let fs = Math.max(6, Math.min(base * (slot.size ?? 0.08), slot.max || 160));
  const m = base * 0.035;
  const fam = fontStack(slot.font || (st && st.fontFamily) || 'Arial');
  const font = (k) => `${slot.bold !== false ? 'bold ' : ''}${k}px ${fam}`;
  ctx.save();
  ctx.font = font(fs);
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
  const pad = slot.bg ? fs * 0.4 : 0;
  const p0 = slot.pos || 't';
  const corner = p0.includes('l') || p0.includes('r');                    // side columns: leave room for the opposite corner (logo…)
  const avail = (corner ? box.w * 0.6 : box.w) - 2 * m - 2 * pad;
  if (widest > avail) { fs *= avail / widest; ctx.font = font(fs); }
  const lh = fs * 1.18;
  const tw = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const th = lh * lines.length;
  const pos = slot.pos || 't';
  const col = pos.includes('l') ? 0 : pos.includes('r') ? 2 : 1;
  const row = pos.startsWith('t') ? 0 : pos.startsWith('b') ? 2 : 1;
  const bw = tw + 2 * pad, bh = th + 2 * pad * 0.7;
  let x = col === 0 ? box.x + m : col === 2 ? box.x + box.w - bw - m : box.x + (box.w - bw) / 2;
  let y = row === 0 ? box.y + m : row === 2 ? box.y + box.h - bh - m : box.y + (box.h - bh) / 2;
  y += (slot.offY || 0) * box.h;
  ctx.globalAlpha = slot.opacity ?? 1;
  if (slot.bg) {
    ctx.fillStyle = rgba(slot.bgColor || '#000000', slot.bgOpacity ?? 0.55);
    const r = Math.min(bh / 2, fs * 0.35);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, bw, bh, r); else ctx.rect(x, y, bw, bh);
    ctx.fill();
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = col === 0 ? 'left' : col === 2 ? 'right' : 'center';
  const tx = col === 0 ? x + pad : col === 2 ? x + bw - pad : x + bw / 2;
  ctx.fillStyle = slot.color || '#FFFFFF';
  if (slot.stroke) { ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = Math.max(1, fs * 0.1); ctx.lineJoin = 'round'; }
  lines.forEach((l, i) => {
    const ly = y + pad * 0.7 + lh * (i + 0.5);
    if (slot.stroke) ctx.strokeText(l, tx, ly);
    ctx.fillText(l, tx, ly);
  });
  ctx.restore();
}

/** Logo placed on a 3×3 anchor grid of the box (size relative to the box short side, capped in px). */
export function drawLogoSlot(ctx, img, slot, box) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const base = Math.min(box.w, box.h);
  const maxSide = Math.min(base * (slot.size ?? 0.16), slot.max || 400);
  const k = Math.min(maxSide / iw, maxSide / ih);
  const w = iw * k, h = ih * k;
  const m = base * (slot.margin ?? 0.035);
  const pos = slot.pos || 'br';
  const col = pos.includes('l') ? 0 : pos.includes('r') ? 2 : 1;
  const row = pos.startsWith('t') ? 0 : pos.startsWith('b') ? 2 : 1;
  let x = col === 0 ? box.x + m : col === 2 ? box.x + box.w - w - m : box.x + (box.w - w) / 2;
  let y = row === 0 ? box.y + m : row === 2 ? box.y + box.h - h - m : box.y + (box.h - h) / 2;
  y += (slot.offY || 0) * box.h;
  ctx.save();
  ctx.globalAlpha = slot.opacity ?? 0.9;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

// ==================================================================== drawing
export function fontStack(f) {
  const fam = (f || 'Arial').includes(' ') ? `"${f}"` : (f || 'Arial');
  return `${fam}, "Helvetica Neue", Helvetica, Arial, sans-serif`;
}

function tileColor(s, pal, c, r, ti) {
  const cols = ti.cols, rows = ti.rows;
  switch (s.pattern) {
    case 'solid': return pal[0];
    case 'tone': return (c + r) % 2 ? shade(pal[0], 1 - clamp(toNum(s.colors.tone, 0.22), 0, 0.9)) : pal[0];
    case 'outline': return (c + r) % 2 ? shade(pal[0], 0.1) : shade(pal[0], 0.16);
    case 'gradient': {
      const C = s.colors;
      let tt = C.gradDir === 'h' ? (cols > 1 ? c / (cols - 1) : 0) : (rows > 1 ? r / (rows - 1) : 0);
      if ((C.gradMirror === 'v' && C.gradDir === 'h') || (C.gradMirror === 'h' && C.gradDir !== 'h')) tt = 1 - tt;   // symmetric pair: mirrored direction
      const base = mix(hueShift(C.gradA || '#FF1A1A', toNum(C.hue, 0)), hueShift(C.gradB || '#1E1EFF', toNum(C.hue, 0)), tt);
      return (c + r) % 2 ? shade(base, 0.62) : base;
    }
    case 'bars': {
      const bars = ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF', '#000000'];
      const cx = (c + 0.5) / cols;
      return bars[Math.min(bars.length - 1, Math.floor(cx * bars.length))];
    }
    case 'grayramp': {
      const v = cols > 1 ? c / (cols - 1) : 1;
      const g = Math.round(v * 255);
      return `rgb(${g},${g},${g})`;
    }
    case 'checker3': {   // 3 tones: the palette when it has 3+ colours, else the first colour in 3 shades
      const p3 = pal.length >= 3 ? pal.slice(0, 3) : [pal[0], shade(pal[0], 0.62), shade(pal[0], 0.36)];
      return p3[((c % 3) + (r % 3) * 2) % 3];
    }
    case 'rows': case 'cols': {   // stripes per cabinet row / column (2..4 palette colours, 1 colour = 2 shades)
      const pp = pal.length >= 2 ? pal : [pal[0], shade(pal[0], 0.55)];
      return pp[(s.pattern === 'rows' ? r : c) % pp.length];
    }
    default: { // checker
      const n = pal.length;
      if (n <= 1) return pal[0];
      const idx = n === 2 ? (c + r) % 2 : (c + 2 * r) % n;
      return pal[idx];
    }
  }
}

function rowLetters(i) {
  let s = '';
  i += 1;
  while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); }
  return s;
}

function tileNumber(mode, c, r, ti, counter) {
  switch (mode) {
    case 'colrow': return `${c + 1}.${r + 1}`;
    case 'rowcol': return `${r + 1}.${c + 1}`;
    case 'letters': return `${rowLetters(r)}.${c + 1}`;
    case 'index': return String(counter.i);
    case 'snake-h': return String(r % 2 === 0 ? r * ti.cols + c + 1 : r * ti.cols + (ti.cols - c));
    case 'snake-v': return String(c % 2 === 0 ? c * ti.rows + r + 1 : c * ti.rows + (ti.rows - r));
    default: return '';
  }
}

/**
 * Smooth patterns: 'compgrad' = the project gradient seen through the screen's place in the composition
 * (continuous across screens), 'soft' = the screen's colour family as a soft gradient.
 * Every other cabinet is darkened by colors.tone so the map stays readable (cabinet count, orientation).
 */
function drawSmoothTiles(ctx, s, p, pal, ti, xs, ys, virt) {
  const W = s.w, H = s.h, C = s.colors || {};
  const hue = toNum(C.hue, 0);
  const smooth = C.smooth !== false;
  if (s.pattern === 'compgrad' && p) {
    const g = p.gradient || {};
    const geo = gradGeometry(g, gradExtent(p));
    if (smooth) {
      // fill in composition space: the canvas gradient is defined with comp coordinates
      const rr = ((s.comp.rot % 360) + 360) % 360, sw = rr === 90 || rr === 270;
      const cs = compScale(s), cz = compSize(s);
      const bw = sw ? cz.h : cz.w, bh = sw ? cz.w : cz.h;
      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(1 / cs.sx, 1 / cs.sy);
      if (s.comp.flip) ctx.scale(-1, 1);
      ctx.rotate(-rr * Math.PI / 180);
      ctx.translate(-(s.comp.x + bw / 2), -(s.comp.y + bh / 2));
      const cg = geo.type === 'radial' ? ctx.createRadialGradient(geo.cx, geo.cy, 0, geo.cx, geo.cy, geo.r) : ctx.createLinearGradient(geo.x0, geo.y0, geo.x1, geo.y1);
      for (const st of gradLineStops(g)) cg.addColorStop(st.p, hue ? gradColor({ stops: [st] }, 0, hue) : st.c);
      ctx.fillStyle = cg;
      ctx.fillRect(s.comp.x - 2, s.comp.y - 2, bw + 4, bh + 4);
      ctx.restore();
    } else {
      for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) {
        const [x, y] = surfaceToComp(s, (xs[c] + xs[c + 1]) / 2, (ys[r] + ys[r + 1]) / 2);
        ctx.fillStyle = gradColor(g, gradT(geo, x, y, g), hue);
        ctx.fillRect(xs[c], ys[r], xs[c + 1] - xs[c], ys[r + 1] - ys[r]);
      }
    }
  } else {
    // soft: light → dark shade of the screen's family
    const fam = C.preset && C.preset !== 'Custom' && COLOR_PRESETS[C.preset] ? COLOR_PRESETS[C.preset].map((x) => hueShift(x, hue)) : [pal[0], pal[1] || shade(pal[0], 0.45)];
    const a = fam[0], b = fam.length > 2 ? fam[2] : fam[1];
    const d = C.gradDir || 'v';
    const mx = C.gradMirror === 'v', my = C.gradMirror === 'h';     // symmetric pair: mirrored direction
    const lg = d === 'h' ? (mx ? ctx.createLinearGradient(W, 0, 0, 0) : ctx.createLinearGradient(0, 0, W, 0)) : d === 'd' ? ctx.createLinearGradient(mx ? W : 0, my ? H : 0, mx ? 0 : W, my ? 0 : H) : d === 'r' ? null : (my ? ctx.createLinearGradient(0, H, 0, 0) : ctx.createLinearGradient(0, 0, 0, H));
    const fill = lg || ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) / 2);
    fill.addColorStop(0, a); if (fam.length > 2) fill.addColorStop(0.55, fam[1]); fill.addColorStop(1, b);
    if (smooth) { ctx.fillStyle = fill; ctx.fillRect(0, 0, W, H); }
    else for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) {
      const fc = mx ? 1 - (c + 0.5) / ti.cols : (c + 0.5) / ti.cols, fr = my ? 1 - (r + 0.5) / ti.rows : (r + 0.5) / ti.rows;
      const u = d === 'h' ? fc : d === 'd' ? (fc + fr) / 2 : d === 'r' ? Math.hypot(fc - 0.5, fr - 0.5) / 0.7071 : fr;
      ctx.fillStyle = fam.length > 2 ? (u < 0.55 ? mix(a, fam[1], u / 0.55) : mix(fam[1], b, (u - 0.55) / 0.45)) : mix(a, b, u);
      ctx.fillRect(xs[c], ys[r], xs[c + 1] - xs[c], ys[r + 1] - ys[r]);
    }
  }
  // cabinet checker (technical readability) + virtual cabinets
  const tone = clamp(toNum(C.tone, 0.22), 0, 0.9);
  ctx.save();
  if (tone > 0) {
    ctx.fillStyle = `rgba(0,0,0,${tone})`;
    ctx.beginPath();
    for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) if ((c + r) % 2) ctx.rect(xs[c], ys[r], xs[c + 1] - xs[c], ys[r + 1] - ys[r]);
    ctx.fill();
  }
  if (virt.size) {
    ctx.fillStyle = '#262626';
    for (const key of virt) { const [c, r] = key.split(',').map(Number); if (c < ti.cols && r < ti.rows) ctx.fillRect(xs[c], ys[r], xs[c + 1] - xs[c], ys[r + 1] - ys[r]); }
  }
  ctx.restore();
}

/** Draw a full surface pattern in its own pixel space (0..w, 0..h); custom cabinet shapes (v1.50.234): pixels outside
 *  the shape black (the cabinet keeps its resolution on the output), thin outline of the shape. */
export function drawSurface(ctx, s, st, logoImg, p) {
  drawSurfaceBase(ctx, s, st, logoImg, p);
  if (s.kind === 'proj' || !s.shapes) return;
  const keys = Object.keys(s.shapes); if (!keys.length) return;
  const ti = tileInfo(s), virt = new Set(s.virtual || []);
  ctx.save();
  for (const k of keys) {
    const sh = CAB_SHAPES[s.shapes[k]]; if (!sh || virt.has(k)) continue;
    const [c, r] = k.split(',').map(Number); if (c >= ti.cols || r >= ti.rows) continue;
    const x0 = Math.round(c * ti.tw), y0 = Math.round(r * ti.th), x1 = Math.min(s.w, Math.round((c + 1) * ti.tw)), y1 = Math.min(s.h, Math.round((r + 1) * ti.th));
    const w = x1 - x0, hh = y1 - y0;
    ctx.beginPath(); ctx.rect(x0, y0, w, hh);
    sh.pts.forEach(([u, v], i) => (i ? ctx.lineTo(x0 + u * w, y0 + v * hh) : ctx.moveTo(x0 + u * w, y0 + v * hh))); ctx.closePath();
    ctx.fillStyle = '#000'; ctx.fill('evenodd');
    ctx.beginPath(); sh.pts.forEach(([u, v], i) => (i ? ctx.lineTo(x0 + u * w, y0 + v * hh) : ctx.moveTo(x0 + u * w, y0 + v * hh))); ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, Math.min(w, hh) / 120); ctx.stroke();
  }
  ctx.restore();
}
function drawSurfaceBase(ctx, s, st, logoImg, p) {
  if (st.mapOff && PROJ_PATTERNS.includes(s.pattern)) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, s.w, s.h); return; }   // display layer « Mire » off
  if (PROJ_PATTERNS.includes(s.pattern)) { drawProjPattern(ctx, s, st, p); return; }   // projection screen: alignment patterns
  if (s.pattern === 'compimg') { if (p && drawCompImage(ctx, s, p)) return; drawSurface(ctx, { ...s, pattern: s.kind === 'proj' ? 'projgrid' : 'checker' }, st, logoImg, p); return; }   // no image yet: the usual pattern
  const W = s.w, H = s.h;
  const ti = tileInfo(s);
  const pal = surfacePalette(s);
  const virt = new Set(s.virtual || []);
  const xs = [], ys = [];
  for (let c = 0; c <= ti.cols; c++) xs.push(Math.min(W, Math.round(c * ti.tw)));
  for (let r = 0; r <= ti.rows; r++) ys.push(Math.min(H, Math.round(r * ti.th)));

  // split piece of a screen: tile colours, numbering and guides continue over the original screen
  const J = jointOf(s, p);
  const G = J ? jointCabGrid(p, s) : null;        // v1.50.266: offsets in real cabinets of the other pieces
  const oc = G ? G.oc : 0, orr = G ? G.or : 0;
  const tiG = G ? { ...ti, cols: Math.max(ti.cols, G.cols), rows: Math.max(ti.rows, G.rows) } : ti;
  // 1. tiles
  if (st.mapOff) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }      // display layer « Mire » off: black screen, guides / cabling stay
  else if (s.pattern === 'compgrad' || s.pattern === 'soft') drawSmoothTiles(ctx, s, p, pal, ti, xs, ys, virt);
  else for (let r = 0; r < ti.rows; r++) {
    for (let c = 0; c < ti.cols; c++) {
      const x0 = xs[c], x1 = xs[c + 1], y0 = ys[r], y1 = ys[r + 1];
      ctx.fillStyle = virt.has(c + ',' + r) ? '#262626' : tileColor(s, pal, c + oc, r + orr, tiG);
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
  }
  if (s.pattern === 'outline' && !st.mapOff) {   // fine inner frame of every cabinet in the screen colour
    const ow = Math.max(1, Math.min(ti.tw, ti.th) * 0.035);
    ctx.save();
    ctx.strokeStyle = rgba(pal[0], 0.95); ctx.lineWidth = ow;
    ctx.beginPath();
    for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) {
      if (virt.has(c + ',' + r)) continue;
      const i = ow * 1.5;
      ctx.rect(xs[c] + i, ys[r] + i, xs[c + 1] - xs[c] - 2 * i, ys[r + 1] - ys[r] - 2 * i);
    }
    ctx.stroke();
    ctx.restore();
  }

  const base = Math.min(W, H);
  const lw = Math.max(1, st.gridWidth || 1);

  // 2. faint X in each tile
  if (st.tileX && ti.cols * ti.rows <= 40000) {
    ctx.save();
    ctx.strokeStyle = rgba('#000000', st.tileXOpacity ?? 0.18);
    ctx.lineWidth = lw;
    ctx.beginPath();
    for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) {
      const x0 = xs[c], x1 = xs[c + 1], y0 = ys[r], y1 = ys[r + 1];
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.moveTo(x1, y0); ctx.lineTo(x0, y1);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 2b. per-cabinet marks (HappyMaps style): corner crosspoints, centre plus, circle
  const tm = st.tileMarks || 'none';
  if (tm !== 'none' && ti.cols * ti.rows <= 40000) {
    ctx.save();
    ctx.strokeStyle = rgba(st.guideColor || '#FFFFFF', st.tileMarkOpacity ?? 0.6);
    ctx.lineWidth = lw;
    ctx.beginPath();
    const tmin = Math.min(ti.tw, ti.th);
    if (tm === 'cross') {
      const a = Math.max(3, tmin * 0.09);
      for (let r = 0; r <= ti.rows; r++) for (let c = 0; c <= ti.cols; c++) { const x = xs[c], y = ys[r]; ctx.moveTo(x - a, y); ctx.lineTo(x + a, y); ctx.moveTo(x, y - a); ctx.lineTo(x, y + a); }
    }
    if (tm === 'plus' || tm === 'ring') {
      const a = Math.max(3, tmin * 0.12);
      for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) { if (virt.has(c + ',' + r)) continue; const x = (xs[c] + xs[c + 1]) / 2, y = (ys[r] + ys[r + 1]) / 2; ctx.moveTo(x - a, y); ctx.lineTo(x + a, y); ctx.moveTo(x, y - a); ctx.lineTo(x, y + a); }
    }
    if (tm === 'circle' || tm === 'ring') {
      for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) {
        if (virt.has(c + ',' + r)) continue;
        const x = (xs[c] + xs[c + 1]) / 2, y = (ys[r] + ys[r + 1]) / 2, rad = Math.max(2, Math.min(xs[c + 1] - xs[c], ys[r + 1] - ys[r]) * 0.38);
        ctx.moveTo(x + rad, y); ctx.arc(x, y, rad, 0, Math.PI * 2);
      }
    }
    ctx.stroke();
    ctx.restore();
  }
  // 3. virtual tiles hatch
  if (virt.size) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    for (const key of virt) {
      const [c, r] = key.split(',').map(Number);
      if (c >= ti.cols || r >= ti.rows) continue;
      const x0 = xs[c], x1 = xs[c + 1], y0 = ys[r], y1 = ys[r + 1];
      ctx.save();
      ctx.beginPath(); ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip();
      ctx.beginPath();
      const step = Math.max(6, Math.min(x1 - x0, y1 - y0) / 10);
      for (let d = -(y1 - y0); d < x1 - x0; d += step) { ctx.moveTo(x0 + d, y1); ctx.lineTo(x0 + d + (y1 - y0), y0); }
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 4. tile grid
  if (st.grid && ti.cols * ti.rows > 1) {
    ctx.save();
    ctx.strokeStyle = rgba(st.gridColor || '#fff', st.gridOpacity ?? 0.55);
    ctx.lineWidth = lw;
    if (st.gridDashed) ctx.setLineDash([Math.max(3, ti.tw / 16), Math.max(3, ti.tw / 16)]);
    ctx.beginPath();
    for (let c = 1; c < ti.cols; c++) { const x = xs[c] + (lw % 2 ? 0.5 : 0); ctx.moveTo(x, 0); ctx.lineTo(x, H); }
    for (let r = 1; r < ti.rows; r++) { const y = ys[r] + (lw % 2 ? 0.5 : 0); ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    // v1.50.202: pre-cabled frames — their outline drawn heavier than the cabinet joints
    const fr = frameOf(s);
    if (fr && (ti.cols > fr.c || ti.rows > fr.r)) {
      ctx.setLineDash([]); ctx.lineWidth = Math.max(lw * 3, Math.min(ti.tw, ti.th) * 0.035);
      ctx.strokeStyle = rgba(st.gridColor || '#fff', Math.min(1, (st.gridOpacity ?? 0.55) + 0.3));
      ctx.beginPath();
      for (let c = fr.c; c < ti.cols; c += fr.c) { ctx.moveTo(xs[c], 0); ctx.lineTo(xs[c], H); }
      for (let r = fr.r; r < ti.rows; r += fr.r) { ctx.moveTo(0, ys[r]); ctx.lineTo(W, ys[r]); }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 5. numbering
  if (st.numbering && st.numbering !== 'none') {
    const fs = Math.max(7, Math.min(ti.tw, ti.th) * 0.17 * (st.numberingScale || 1));
    if (fs * 1.2 < ti.th) {
      ctx.save();
      ctx.font = `bold ${fs}px ${fontStack(st.fontFamily)}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      ctx.fillStyle = rgba('#FFFFFF', st.numberingOpacity ?? 0.75);
      ctx.strokeStyle = rgba('#000000', (st.numberingOpacity ?? 0.75) * 0.6);
      ctx.lineWidth = Math.max(1, fs * 0.12);
      const counter = { i: 0 };
      const par = p ? pxAspect(p, s) : 1, parX = par > 1 ? 1 / par : 1, parY = par < 1 ? par : 1;
      let portMap = null;
      if ((st.numbering === 'port' || st.numbering === 'portno') && p) {
        portMap = new Map();
        const labels = portLabels(p, s), no = st.numbering === 'portno';
        // portno (v1.50.199): « #001 » = place of the cabinet on its cable, as NovaLCT (the port name is on the cable tag)
        dataChain(s, p.processor).ports.forEach((port, k) => port.forEach((tl, i) => { const n = i + 1 + ((labels[k] && labels[k].off) || 0); portMap.set(tl.c + ',' + tl.r, no ? '#' + String(n).padStart(3, '0') : `${labels[k] ? labels[k].main : k + 1}.${n}`); }));
      }
      for (let r = 0; r < ti.rows; r++) for (let c = 0; c < ti.cols; c++) {
        if (virt.has(c + ',' + r)) continue;
        counter.i++;
        const txt = portMap ? (portMap.get(c + ',' + r) || '') : tileNumber(st.numbering, c + oc, r + orr, tiG, counter);
        const cx = (xs[c] + xs[c + 1]) / 2, ty = ys[r] + fs * 0.35;
        if (par !== 1) { ctx.save(); ctx.translate(cx, ty); ctx.scale(parX, parY); ctx.strokeText(txt, 0, 0); ctx.fillText(txt, 0, 0); ctx.restore(); }   // v1.60.1: round on the LED
        else { ctx.strokeText(txt, cx, ty); ctx.fillText(txt, cx, ty); }
      }
      ctx.restore();
    }
  }

  // whole-screen guides of a split piece: drawn in the original screen's frame, clipped to this piece
  ctx.save();
  let gW = W, gH = H, gBase = base;
  if (J) { ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.clip(); ctx.translate(-J.ox, -J.oy); gW = J.W0; gH = J.H0; gBase = Math.min(gW, gH); }
  drawGuides(ctx, st, ti, gW, gH, gBase, lw, pxAspect(p, s));
  ctx.restore();

  // 7. LED cabling (data + power)
  // v1.50.310: the cabling chase shows the order itself — the data cabling map is hidden while it runs (unless kept)
  const chaseOn = !!(st.anim && st.anim.enabled && st.anim.type === 'chase' && !st.anim.chaseCab);
  if (p && ((st.cabling && !chaseOn) || st.powerPath)) drawChains(ctx, s, chaseOn ? { ...st, cabling: false } : st, p, xs, ys, ti);

  // (centre label is drawn at composite time — per slice or per surface — see drawLabel)
}

/** Circle, diagonals, axes, concentric circles, border and corner markers of a screen (W × H frame). */
/** v1.50.314: width ÷ height of one pixel (open cabinets « 1 line in 2 »: 0.5) — the circles of the pattern are drawn
 *  as ellipses in pixels so they are round on the LED. 1 for square pixels / unknown cabinets. */
/** v1.60.1: draws fn(box) so that what it draws keeps its proportions on the LED (pixels not square): the context is
 *  squeezed by the pixel ratio around the box centre and fn gets the box in the squeezed space. */
function withPixelAspect(ctx, box, par, fn) {
  if (!(par > 0) || par === 1) { fn(box); return; }
  const sx = par > 1 ? 1 / par : 1, sy = par < 1 ? par : 1, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  ctx.save(); ctx.translate(cx, cy); ctx.scale(sx, sy);
  try { fn({ x: -box.w / sx / 2, y: -box.h / sy / 2, w: box.w / sx, h: box.h / sy }); } finally { ctx.restore(); }
}
function pxAspect(p, s) {
  try { const m = surfaceMeters(p, s); if (m.assumed || !(m.mx > 0 && m.my > 0)) return 1; const a = m.mx / m.my; return Math.abs(a - 1) < 0.02 ? 1 : a; } catch (_) { return 1; }
}
function drawGuides(ctx, st, ti, W, H, base, lw, par = 1) {
  if (st.outerCircles) {   // concentric circles from the centre, spaced by one cabinet
    ctx.save();
    ctx.strokeStyle = rgba(st.guideColor || '#FFFFFF', (st.guideOpacity ?? 0.85) * 0.6);
    ctx.lineWidth = lw;
    const stp = Math.max(8, Math.min(ti.tw, ti.th));
    const rmax = Math.hypot(W, H) / 2;
    ctx.beginPath();
    for (let rr = stp; rr < rmax && rr / stp < 400; rr += stp) { ctx.moveTo(W / 2 + rr, H / 2); ctx.arc(W / 2, H / 2, rr, 0, Math.PI * 2); }
    ctx.stroke();
    ctx.restore();
  }

  // 6. guides
  ctx.save();
  const gcol = rgba(st.guideColor || '#fff', st.guideOpacity ?? 0.85);
  const gw = Math.max(1, (st.guideWidth || 1.5) * Math.max(1, base / 1000));
  ctx.strokeStyle = gcol;
  ctx.lineWidth = gw;
  const dl = Math.max(4, (st.guideDash ?? 8) * Math.max(1, base / 800));
  const dash = st.guideDash === 0 ? [] : [dl, dl];

  if (st.diagonals) {
    ctx.setLineDash(dash);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, H); ctx.moveTo(W, 0); ctx.lineTo(0, H); ctx.stroke();
  }
  if (st.circle) {
    ctx.setLineDash(dash);
    ctx.beginPath();
    if (par === 1) ctx.arc(W / 2, H / 2, Math.max(1, base / 2 * (st.circleSize ?? 0.9) - gw / 2), 0, Math.PI * 2);
    else {   // round on the LED: the frame's real shorter side, then back to pixels on each axis
      const rr = Math.min(W * par, H) / 2 * (st.circleSize ?? 0.9);
      ctx.ellipse(W / 2, H / 2, Math.max(1, rr / par - gw / 2), Math.max(1, rr - gw / 2), 0, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
  if (st.cornerCircles) {
    ctx.setLineDash(dash);
    const cr = base * 0.12;
    ctx.beginPath();
    for (const [cx, cy] of [[cr, cr], [W - cr, cr], [cr, H - cr], [W - cr, H - cr]]) { ctx.moveTo(cx + cr, cy); ctx.arc(cx, cy, cr, 0, Math.PI * 2); }
    ctx.stroke();
  }
  if (st.axis) {
    ctx.setLineDash([]);
    ctx.beginPath();
    const ax = Math.round(W / 2) + (gw % 2 ? 0.5 : 0), ay = Math.round(H / 2) + (gw % 2 ? 0.5 : 0);
    ctx.moveTo(ax, 0); ctx.lineTo(ax, H); ctx.moveTo(0, ay); ctx.lineTo(W, ay);
    ctx.stroke();
  }
  ctx.restore();

  if (st.border) {
    const bw = Math.max(1, st.borderWidth || 2);
    ctx.save();
    ctx.strokeStyle = st.borderColor || '#fff';
    ctx.lineWidth = bw;
    ctx.strokeRect(bw / 2, bw / 2, W - bw, H - bw);
    ctx.restore();
  }
  if (st.cornerMarkers) {
    const m = clamp(base * 0.05, 6, 40);
    ctx.save();
    ctx.fillStyle = st.cornerMarkerColor || '#4DFFE1';
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(m, 0); ctx.lineTo(0, m); ctx.closePath();
    ctx.moveTo(W, 0); ctx.lineTo(W - m, 0); ctx.lineTo(W, m); ctx.closePath();
    ctx.moveTo(0, H); ctx.lineTo(m, H); ctx.lineTo(0, H - m); ctx.closePath();
    ctx.moveTo(W, H); ctx.lineTo(W - m, H); ctx.lineTo(W, H - m); ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

}

/**
 * Composition view: shared cables (a port / circuit running from one screen to the next) drawn as they really go — a
 * dashed line from the last cabinet of a piece to the first cabinet of the next piece, in the cable's colour.
 */
function drawJumpers(ctx, p) {
  const st = p.style || {};
  const kinds = [st.cabling ? 'data' : null, st.powerPath ? 'power' : null].filter(Boolean);
  for (const kind of kinds) {
    const g = chainGraph(p, kind);
    // segments cached per graph (same object while the cabling is unchanged) and screen placement
    const links = [...g].filter(([, e]) => e.next);
    if (!links.length) continue;
    const posKey = links.map(([k, e]) => { const A = getSurface(p, k.split(':')[0]), B = getSurface(p, e.next.split(':')[0]); return A && B ? [A.comp.x, A.comp.y, A.comp.rot, A.comp.flip, A.w, A.h, B.comp.x, B.comp.y, B.comp.rot, B.comp.flip, B.w, B.h, A.visible, B.visible].join(',') : ''; }).join('|') + (st.cablingWidth || 1) + JSON.stringify([p.processor.portLabel, p.processor.redundancy, p.power.autoNumber]);
    const memo = JUMP_CACHE.get(kind);
    if (memo && memo.g === g && memo.posKey === posKey) { for (const sg of memo.segs) paintJumper(ctx, sg); continue; }
    const segs = [];
    for (const [key, e] of links) {
      if (!e.next) continue;
      const [sa, ka] = key.split(':'), [sb, kb] = e.next.split(':');
      const A = getSurface(p, sa), B = getSurface(p, sb);
      if (!A || !B || A.visible === false || B.visible === false) continue;
      const chA = (kind === 'data' ? dataChain(A, p.processor).ports : powerChain(A, p.power, p.cabling).circuits)[+ka];
      const chB = (kind === 'data' ? dataChain(B, p.processor).ports : powerChain(B, p.power, p.cabling).circuits)[+kb];
      if (!chA || !chB || !chA.length || !chB.length) continue;
      const tA = tileInfo(A), tB = tileInfo(B);
      const cenOf = (s, ti, q) => surfaceToComp(s, Math.min(s.w, (q.c + 0.5) * ti.tw), Math.min(s.h, (q.r + 0.5) * ti.th));
      const [x0, y0] = cenOf(A, tA, chA[chA.length - 1]), [x1, y1] = cenOf(B, tB, chB[0]);
      let col;
      if (kind === 'data') { const lb = portLabels(p, A)[+ka]; col = PORT_COLORS[((lb ? lb.g : 1) - 1) % PORT_COLORS.length]; }
      else { const nb = circuitNumbers(p, A)[+ka]; col = PORT_COLORS[(PORT_COLORS.length - 1 - (((nb ? nb.n : 1) - 1) % PORT_COLORS.length))]; }
      const tmin = Math.min(tA.tw, tA.th, tB.tw, tB.th), lw = Math.max(2, tmin * 0.06 * (st.cablingWidth || 1));
      segs.push({ x0, y0, x1, y1, col, lw });
    }
    JUMP_CACHE.set(kind, { g, posKey, segs });
    for (const sg of segs) paintJumper(ctx, sg);
  }
}
const JUMP_CACHE = new Map();
function paintJumper(ctx, { x0, y0, x1, y1, col, lw }) {
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = lw * 2.2; ctx.setLineDash([lw * 3, lw * 2]); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.stroke(); ctx.setLineDash([]);
  const a = Math.atan2(y1 - y0, x1 - x0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, sz = lw * 3.2;
  ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(mx + Math.cos(a) * sz, my + Math.sin(a) * sz); ctx.lineTo(mx + Math.cos(a + 2.5) * sz, my + Math.sin(a + 2.5) * sz); ctx.lineTo(mx + Math.cos(a - 2.5) * sz, my + Math.sin(a - 2.5) * sz); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(x0, y0, lw * 1.4, 0, Math.PI * 2); ctx.arc(x1, y1, lw * 1.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawChains(ctx, s, st, p, xs, ys, ti) {
  const W = s.w, H = s.h;
  const tmin = Math.min(ti.tw, ti.th);
  const cen = (t) => [(xs[t.c] + xs[t.c + 1]) / 2, (ys[t.r] + ys[t.r + 1]) / 2];
  const lw = Math.max(1.5, tmin * 0.045 * (st.cablingWidth || 1));
  const fam = fontStack(st.fontFamily);
  /** Nearest point of the screen's outline (where a cable from the processor comes in / goes back). */
  const edgeOf = (x, y) => {
    const c = [[x, 0], [W - x, 1], [y, 2], [H - y, 3]].reduce((a, b) => (b[0] < a[0] ? b : a));
    return c[1] === 0 ? [0, y] : c[1] === 1 ? [W, y] : c[1] === 2 ? [x, 0] : [x, H];
  };
  if (st.cablingDim > 0) { ctx.fillStyle = rgba('#000000', st.cablingDim); ctx.fillRect(0, 0, W, H); }

  const arrow = (x0, y0, x1, y1, size) => {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, a = Math.atan2(y1 - y0, x1 - x0);
    ctx.beginPath();
    ctx.moveTo(mx + Math.cos(a) * size, my + Math.sin(a) * size);
    ctx.lineTo(mx + Math.cos(a + 2.5) * size, my + Math.sin(a + 2.5) * size);
    ctx.lineTo(mx + Math.cos(a - 2.5) * size, my + Math.sin(a - 2.5) * size);
    ctx.closePath(); ctx.fill();
  };
  const tag = (x, y, text, color, fs, round, ring) => {
    ctx.font = `bold ${fs}px ${fam}`;
    const w = ctx.measureText(text).width + fs * 0.7, h = fs * 1.35;
    ctx.fillStyle = color;
    roundRect(ctx, x - w / 2, y - h / 2, w, h, round ? h / 2 : h * 0.2); ctx.fill();
    ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, fs * 0.08); ctx.stroke();
    if (ring) {   // processor colour (Project processors): thick outer ring around the port tag
      const k = Math.max(1.5, fs * 0.22);
      ctx.save(); ctx.strokeStyle = ring; ctx.lineWidth = k;
      roundRect(ctx, x - w / 2 - k * 0.8, y - h / 2 - k * 0.8, w + k * 1.6, h + k * 1.6, round ? h / 2 + k : h * 0.2 + k); ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + fs * 0.04);
  };
  /** Outlined tag (dark, coloured text): where a shared cable comes from / goes to, kept inside the screen. */
  const ghost = (x, y, text, color, fs) => {
    ctx.save();
    ctx.font = `bold ${fs}px ${fam}`;
    const w = ctx.measureText(text).width + fs * 0.8, h = fs * 1.4;
    const cx = Math.min(W - w / 2 - 1, Math.max(w / 2 + 1, x)), cy = Math.min(H - h / 2 - 1, Math.max(h / 2 + 1, y));
    ctx.fillStyle = 'rgba(0,0,0,0.82)'; roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h * 0.25); ctx.fill();
    ctx.setLineDash([fs * 0.3, fs * 0.2]); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, fs * 0.1); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, cx, cy + fs * 0.04);
    ctx.restore();
  };
  const short = (n) => { n = String(n || ''); return n.length > 16 ? n.slice(0, 15) + '…' : n; };

  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (st.cabling) {
    const { ports, tilePx, portPx } = dataChain(s, p.processor);
    const labels = portLabels(p, s);
    ports.forEach((port, k) => {
      const lb = labels[k] || { g: k + 1, main: 'P' + (k + 1), backup: null };
      const col = PORT_COLORS[(lb.g - 1) % PORT_COLORS.length];
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw;
      ctx.beginPath();
      port.forEach((t, i) => { const [x, y] = cen(t); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
      ctx.stroke();
      for (let i = 1; i < port.length; i++) { const [x0, y0] = cen(port[i - 1]); const [x1, y1] = cen(port[i]); arrow(x0, y0, x1, y1, lw * 2.2); }
      if (st.cablingLabels && port.length) {
        const [x, y] = cen(port[0]);
        const fs = Math.max(7, tmin * 0.2);
        // main feed: the cable comes in from the nearest edge of the screen (solid stub + arrow)
        const [mx, my] = edgeOf(x, y);
        if (Math.hypot(mx - x, my - y) > 1) {
          ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw * 1.3;
          if (lb.cont) ctx.setLineDash([lw * 3, lw * 2]);   // the cable comes from another screen (shared port)
          ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x, y); ctx.stroke(); ctx.setLineDash([]); arrow(mx, my, x, y, lw * 2.6);
          ctx.restore();
        }
        if (lb.cont) {   // piece of a cable that comes from another screen: outlined port name + where it comes from, at the edge
          ghost(x, y, lb.main, col, fs * 0.9);
          if (lb.fromName) ghost(mx + (x - mx) * 0.15, my + (y - my) * 0.15 + (Math.abs(my - y) < 1 ? -fs * 1.6 : 0), '← ' + short(lb.fromName), col, fs * 0.75);
        } else tag(x, y, lb.main, col, fs, true, portProcColor(p, lb.g));
        if (st.cablingUsage !== false && !lb.cont) {
          // load of the port: small counter on its line, next to the second cabinet (or under the port tag)
          const pct = Math.round((lb.total || port.length) * tilePx / Math.max(1, portPx) * 100);   // whole cable, all screens
          const [ux, uy] = port.length > 1 ? cen(port[1]) : [x, y + fs * 1.6];
          const txt = pct + '%', f2 = fs * 0.78;
          ctx.save();
          ctx.font = `bold ${f2}px ${fam}`;
          const w = ctx.measureText(txt).width + f2 * 0.7, hh = f2 * 1.3;
          ctx.fillStyle = 'rgba(0,0,0,0.78)'; roundRect(ctx, ux - w / 2, uy - hh / 2, w, hh, hh / 2); ctx.fill();
          ctx.fillStyle = pct > 100 ? '#FF5D6C' : pct > Math.round(portHeadroom(p.processor) * 100) ? '#F2C94C' : col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(txt, ux, uy + f2 * 0.04);
          ctx.restore();
        }
        const [ex, ey] = cen(port[port.length - 1]);
        if (lb.backup) {
          // redundancy: the backup cable leaves the last cabinet of the chain and goes back to the processor (loop) —
          // dashed line to the nearest edge of the screen, backup port name at the edge
          const [bx, by] = edgeOf(ex, ey);
          ctx.save();
          ctx.strokeStyle = col; ctx.lineWidth = lw * 1.3; ctx.setLineDash([lw * 3, lw * 2]);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(bx, by); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex, ey, lw * 2, 0, Math.PI * 2); ctx.fill();
          ctx.font = `bold ${fs * 0.85}px ${fam}`;
          const w = ctx.measureText(lb.backup).width + fs * 0.7, hh = fs * 1.2;
          // label just inside the edge
          const lx = Math.min(W - w / 2 - 1, Math.max(w / 2 + 1, bx)), ly = Math.min(H - hh / 2 - 1, Math.max(hh / 2 + 1, by));
          ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = Math.max(1.5, fs * 0.12);
          ctx.setLineDash([fs * 0.25, fs * 0.15]);
          roundRect(ctx, lx - w / 2, ly - hh / 2, w, hh, hh / 2); ctx.fill(); ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = col; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(lb.backup, lx, ly + fs * 0.03);
          ctx.restore();
        } else if (lb.next) {
          // the cable goes on to another screen: dashed stub to the nearest edge, arrow outwards
          const [nx, ny] = edgeOf(ex, ey);
          ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw * 1.3; ctx.setLineDash([lw * 3, lw * 2]);
          ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(nx, ny); ctx.stroke(); ctx.setLineDash([]);
          if (Math.hypot(nx - ex, ny - ey) > 1) arrow(ex, ey, nx, ny, lw * 2.6);
          ctx.restore();
          if (st.cablingLabels && lb.toName) { const fs2 = Math.max(7, tmin * 0.2) * 0.75; ghost(nx + (ex - nx) * 0.15, ny + (ey - ny) * 0.15 + (Math.abs(ny - ey) < 1 ? fs2 * 2.1 : 0), '→ ' + short(lb.toName), col, fs2); }
        } else {
          ctx.fillStyle = col; ctx.fillRect(ex - lw * 1.6, ey - lw * 1.6, lw * 3.2, lw * 3.2);
        }
      }
    });
  }
  if (st.powerPath) {
    const { circuits } = powerChain(s, p.power, p.cabling);
    const nums = circuitNumbers(p, s);
    const off = tmin * 0.18;
    ctx.setLineDash([lw * 3, lw * 2]);
    circuits.forEach((cir, k) => {
      const nb = nums[k] || { n: k + 1 };
      const col = PORT_COLORS[(PORT_COLORS.length - 1 - ((nb.n - 1) % PORT_COLORS.length))];
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = lw * 0.8;
      ctx.beginPath();
      cir.forEach((t, i) => { const [x, y] = cen(t); if (i) ctx.lineTo(x + off, y + off); else ctx.moveTo(x + off, y + off); });
      ctx.stroke();
      if (st.cablingLabels && cir.length) {
        const [x, y] = cen(cir[0]);
        ctx.setLineDash([]);
        const ph = circuitPhase(p.power, nb.n, p), mt = circuitMultiTag(p, nb.n);   // v1.50.251: Socapex / multi way next to the line
        const ctxt = 'C' + nb.n + (ph ? ' ' + ph : '') + (mt ? ' · ' + mt : '');
        if (nb.cont) { ghost(x + off, y + off, ctxt, col, Math.max(7, tmin * 0.17)); if (nb.fromName) ghost(x + off, y + off + Math.max(7, tmin * 0.17) * 1.6, '← ' + short(nb.fromName), col, Math.max(7, tmin * 0.17) * 0.8); }
        else tag(x + off, y + off, ctxt, col, Math.max(7, tmin * 0.17), false);
        if (nb.next && nb.toName && cir.length) { const [ex2, ey2] = cen(cir[cir.length - 1]); ghost(ex2 + off, ey2 + off + Math.max(7, tmin * 0.17) * 1.6, '→ ' + short(nb.toName), col, Math.max(7, tmin * 0.17) * 0.8); }
        ctx.setLineDash([lw * 3, lw * 2]);
      }
    });
  }
  ctx.restore();
}

function fitFont(ctx, text, size, maxW, weight, family) {
  let fs = size;
  ctx.font = `${weight} ${fs}px ${family}`;
  const w = ctx.measureText(text).width;
  if (w > maxW && w > 0) { fs = fs * maxW / w; ctx.font = `${weight} ${fs}px ${family}`; }
  return fs;
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strokedText(ctx, st, text, x, y, fs) {
  if (st.textStroke) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = st.strokeColor || '#000';
    ctx.lineWidth = Math.max(1, fs * (st.strokeWidth ?? 0.08) * 2);
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = st.textColor || '#fff';
  ctx.fillText(text, x, y);
}

export function drawLabel(ctx, s, st, box) {
  if (st.labelShape === 'none' && !st.showName && !st.showSize && !st.showPhysical) return;   // v1.50.314: the physical size alone too
  const bx = box || { x: 0, y: 0, w: s.w, h: s.h };
  const W = bx.w, H = bx.h, cx = bx.x + W / 2, cy = bx.y + H / 2;
  const scale = st.labelScale || 1;
  const cap = Math.max(8, (st.labelMax || 96) * scale);
  // base drives the label size; capped so big surfaces keep a readable label
  const base = Math.min(Math.min(W, H), cap / 0.2);
  const fam = fontStack(st.fontFamily);
  const name = st.showName ? (s.name || '') : '';
  const rw = s._led ? s._led.w : s.w, rh = s._led ? s._led.h : s.h;   // v1.50.316: the LED resolution, also on the composition copy
  const size = st.showSize ? (st.sizeFormat !== 'x' ? `W ${rw}  X  H ${rh}` : `${rw} × ${rh}`) : '';
  const phys = st.showPhysical ? physicalSize(s) : null;
  const shape = st.labelShape;

  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (shape === 'pill') {
    // name + pill style: big stroked name + light pill with dimensions
    let nameFs = fitFont(ctx, name || ' ', Math.min(base * 0.2 * scale, cap), W * 0.86, 'bold', fam);
    const pillFs = Math.max(6, nameFs * 0.34);
    const pillH = pillFs * 1.5;
    const totalH = (name ? nameFs : 0) + (size ? pillH : 0) + (phys ? pillFs * 1.3 : 0);
    let y = cy - totalH / 2;
    if (name) {
      ctx.font = `bold ${nameFs}px ${fam}`;
      strokedText(ctx, st, name, cx, y + nameFs / 2, nameFs);
      y += nameFs;
    }
    if (size) {
      ctx.font = `bold ${pillFs}px ${fam}`;
      const tw = Math.max(ctx.measureText(size).width + pillFs * 1.6, name ? ctx.measureText(name).width * 0 : 0);
      const nw = name ? (ctx.font = `bold ${nameFs}px ${fam}`, ctx.measureText(name).width) : 0;
      const pw = Math.min(W * 0.95, Math.max(tw, nw * 1.04));
      ctx.font = `bold ${pillFs}px ${fam}`;
      const grad = ctx.createLinearGradient(0, y, 0, y + pillH);
      grad.addColorStop(0, shade(st.pillColor || '#D9D9D9', 1.25));
      grad.addColorStop(1, shade(st.pillColor || '#D9D9D9', 0.75));
      ctx.fillStyle = grad;
      roundRect(ctx, cx - pw / 2, y, pw, pillH, pillH * 0.25);
      ctx.fill();
      ctx.fillStyle = st.pillTextColor || '#222';
      ctx.fillText(size, cx, y + pillH / 2 + pillFs * 0.04);
      y += pillH;
    }
    if (phys) {
      ctx.font = `bold ${pillFs}px ${fam}`;
      strokedText(ctx, st, phys, cx, y + pillFs * 0.75, pillFs);
    }
    ctx.restore();
    return;
  }

  // hexagon / circle / rect
  const R = base * 0.3 * scale;
  if (shape === 'hexagon' || shape === 'circle' || shape === 'rect') {
    ctx.beginPath();
    if (shape === 'hexagon') {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + i * Math.PI / 3; // pointy-top
        const px = cx + R * Math.cos(a), py = cy + R * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (shape === 'circle') {
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
    } else {
      const rw = Math.min(W * 0.8, R * 3.2), rh = R * 1.3;
      roundRect(ctx, cx - rw / 2, cy - rh / 2, rw, rh, rh * 0.18);
    }
    ctx.fillStyle = rgba(st.shapeFill || '#000', st.shapeOpacity ?? 0.35);
    ctx.fill();
    if (st.shapeBorderWidth > 0) {
      ctx.strokeStyle = st.shapeBorder || '#fff';
      ctx.lineWidth = Math.max(1, st.shapeBorderWidth * Math.max(1, base / 600));
      ctx.stroke();
    }
  }

  const maxW = shape === 'rect' ? Math.min(W * 0.76, R * 3.0) : (shape === 'none' ? W * 0.86 : R * 1.55);
  const nameFs = name ? fitFont(ctx, name, R * 0.42, maxW, 'bold', fam) : 0;
  const sizeFs = size ? fitFont(ctx, size, Math.max(6, (nameFs || R * 0.42) * 0.45), maxW, 'bold', fam) : 0;
  // v1.50.314: the physical size no longer depends on the resolution being shown
  const physFs = phys ? (sizeFs ? sizeFs * 0.95 : fitFont(ctx, phys, Math.max(6, (nameFs || R * 0.42) * 0.45), maxW, 'bold', fam)) : 0;
  const gap = (nameFs || sizeFs || physFs) * 0.18;
  const total = nameFs + (size ? sizeFs + gap : 0) + (phys ? physFs + gap : 0);
  let y = cy - total / 2;
  if (name) { ctx.font = `bold ${nameFs}px ${fam}`; strokedText(ctx, st, name, cx, y + nameFs / 2, nameFs); y += nameFs + gap; }
  if (size) { ctx.font = `bold ${sizeFs}px ${fam}`; strokedText(ctx, st, size, cx, y + sizeFs / 2, sizeFs); y += sizeFs + gap; }
  if (phys) { ctx.font = `bold ${physFs}px ${fam}`; strokedText(ctx, st, phys, cx, y + physFs / 2, physFs); }
  ctx.restore();
}


/** Slice info overlay — top-left of the slice, in output space (always upright). */
function drawInfo(ctx, sl, name, st) {
  const d = sliceDims(sl);
  const fs = clamp(Math.min(d.dw, d.dh) * 0.075, 9, 26) * (st.infoScale || 1);
  const sc = Math.abs(d.ow - sl.src.w) > 0.5 || Math.abs(d.oh - sl.src.h) > 0.5;
  const r1 = (v) => Math.round(v * 10) / 10;
  const lines = [name, sc ? `W: ${sl.src.w}→${r1(d.ow)} - H: ${sl.src.h}→${r1(d.oh)}` : `W: ${sl.src.w} - H: ${sl.src.h}`, `X: ${r1(sl.x)} - Y: ${r1(sl.y)}` + (sl.rot && !(sl.rot % 90 === 0) ? ` · ${r1(sl.rot)}°` : '')];
  ctx.save();
  ctx.beginPath(); ctx.rect(sl.x, sl.y, d.dw, d.dh); ctx.clip();
  ctx.font = `bold ${fs}px ${fontStack(st.fontFamily)}`;
  ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const pad = fs * 0.4;
  if (st.infoBg) {
    const w = Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(sl.x, sl.y, w, lines.length * fs * 1.12 + pad * 1.4);
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, fs * 0.18);
  ctx.strokeStyle = 'rgba(0,0,0,0.75)';
  ctx.fillStyle = st.infoColor || '#fff';
  lines.forEach((l, i) => {
    const y = sl.y + pad * 0.8 + i * fs * 1.12;
    ctx.strokeText(l, sl.x + pad, y);
    ctx.fillText(l, sl.x + pad, y);
  });
  ctx.restore();
}

/** Animated overlay, drawn in surface space (0..w, 0..h). */
// ---------------------------------------------------------------- test animations
// space 'screen': each screen runs the effect in its own frame (default).
// space 'comp'  : the effect runs over the whole composition; each screen shows its Input Selection of it.
// space 'stage' : the effect runs through the 3D stage in metres (planes moving across the bounding box of the screens);
//                 each screen shows it where it really is (position, rotation, curve, rail, motorisation in progress).
const ANIM_AXIS = { lr: [1, 0, 0], rl: [-1, 0, 0], bt: [0, 1, 0], tb: [0, -1, 0], bf: [0, 0, 1], fb: [0, 0, -1] };
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
let stageBoundsCache = null;   // { p, t, list } — one computation per frame and project
function stageWorlds(p, t) {
  if (stageBoundsCache && stageBoundsCache.p === p && stageBoundsCache.t === t) return stageBoundsCache.list;
  const list = new Map();
  for (const x of p.surfaces || []) {
    if (x.visible === false || !(x.stage && x.stage.placed)) continue;
    try { const w = surfaceWorld(p, x); if (w) list.set(x.id, w); } catch (_) { /* skip */ }
  }
  stageBoundsCache = { p, t, list };
  return list;
}
/** Extent of every placed screen along a unit axis (metres). */
function stageExtent(list, ax) {
  let lo = Infinity, hi = -Infinity;
  for (const w of list.values()) for (const f of w.facets) for (const q of [f.p00, f.p10, f.p01, [f.p10[0] + f.p01[0] - f.p00[0], f.p10[1] + f.p01[1] - f.p00[1], f.p10[2] + f.p01[2] - f.p00[2]]]) { const d = dot3(q, ax); if (d < lo) lo = d; if (d > hi) hi = d; }
  return lo < hi ? [lo, hi] : [0, 1];
}
/** Phase 0..1 of the effect at time t. */
// v1.50.311: every effect twice as slow as before at the same speed setting (8 s a cycle at 1×)
const animPhase = (a, t) => { const period = 8 / Math.max(0.05, toNum(a.speed, 1)); return (t % period) / period; };

const STAGE_TYPES = ['scan', 'bar', 'cross', 'sweep'];
function drawAnim(ctx, s, st, t, p) {
  const a = st.anim;
  let space = p && (a.space === 'comp' || a.space === 'stage' || a.space === 'layout') ? a.space : 'screen';
  if (space === 'layout' && FX_SCREEN_ONLY.includes(a.type)) space = 'screen';
  if (FX_SCREEN_ONLY.includes(a.type)) space = 'screen';                  // corners, cabinets, cabling: each screen's frame
  else if (space === 'stage' && !STAGE_TYPES.includes(a.type)) space = 'comp';   // v1.50.310 effects: flat, run over the composition
  const info = { name: p && p.name, chain: null };
  if ((a.type === 'chase' || a.type === 'stack') && p) {
    try {
      const ti = tileInfo(s), xs = [], ys = [];
      for (let c = 0; c <= ti.cols; c++) xs.push(Math.min(s.w, Math.round(c * ti.tw)));
      for (let r2 = 0; r2 <= ti.rows; r2++) ys.push(Math.min(s.h, Math.round(r2 * ti.th)));
      info.chain = { ports: a.type === 'chase' ? dataChain(s, p.processor).ports : [], xs, ys };
    } catch (_) { /* no cabling */ }
  }
  // v1.50.311: « empile-dalles » over a group: one board across all the screens of the group (composition pixels),
  // the cells outside the screens are walls; each screen shows its part of the game
  if (a.type === 'stack' && a.stackGroup && p && s.group) {
    const gb = stackGroupBoard(p, s);
    if (gb) { info.chain = gb; space = 'comp'; }
  }
  ctx.save();
  if (space === 'stage' && !(s.stage && s.stage.placed)) { /* screen not in the 3D stage: nothing crosses it */ }
  else if (space === 'stage') drawAnimStage(ctx, s, a, t, p);
  else if (space === 'layout') {
    // v1.60.1: the animation runs over a Content Layout as the creatives draw it; each screen shows its zone of it
    // (screen → composition → its zone in the layout: place, quarter turn, scale). A screen not in the layout stays dark.
    const md = (p.contents || []).find((c) => c && c.id === a.layout) || (p.contents || []).find((c) => c && Array.isArray(c.zones) && c.zones.length);
    const z = md && md.zones.find((q) => q.surfaceId === s.id);
    if (z) {
      const b = compBox(s), r = b.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), fx = s.comp.flip ? -1 : 1, cs = compScale(s);
      const m = new DOMMatrix([c * fx, sn * fx, -sn, c, b.x + b.w / 2, b.y + b.h / 2]).multiply(new DOMMatrix([cs.sx, 0, 0, cs.sy, 0, 0])).multiply(new DOMMatrix([1, 0, 0, 1, -s.w / 2, -s.h / 2]));
      const turned = z.rot === 90 || z.rot === 270, zw = (turned ? b.h : b.w) * z.scale, zh = (turned ? b.w : b.h) * z.scale;
      const zr = z.rot * Math.PI / 180;
      const Z = new DOMMatrix().translate(z.x + zw / 2, z.y + zh / 2).rotate(z.rot).scale(z.scale, z.scale).translate(-(b.x + b.w / 2), -(b.y + b.h / 2));
      void zr;
      const inv = Z.multiply(m).inverse();
      ctx.transform(inv.a, inv.b, inv.c, inv.d, inv.e, inv.f);
      drawAnimFlat(ctx, md.w, md.h, a, t, info);
    }
  } else if (space === 'comp') {
    // surface → composition: translate(box centre) · rotate · flip · translate(−w/2, −h/2); draw in composition pixels
    const b = compBox(s), r = b.rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r), fx = s.comp.flip ? -1 : 1;
    const cs = compScale(s);
    const m = new DOMMatrix([c * fx, sn * fx, -sn, c, b.x + b.w / 2, b.y + b.h / 2]).multiply(new DOMMatrix([cs.sx, 0, 0, cs.sy, 0, 0])).multiply(new DOMMatrix([1, 0, 0, 1, -s.w / 2, -s.h / 2]));
    const inv = m.inverse();
    ctx.transform(inv.a, inv.b, inv.c, inv.d, inv.e, inv.f);
    drawAnimFlat(ctx, p.composition.w, p.composition.h, a, t, info);
  } else drawAnimFlat(ctx, s.w, s.h, a, t, info);
  ctx.restore();
  if (a.counter) drawAnimCounter(ctx, s.w, s.h, a, t);
}

/** Board of the « empile-dalles » for the group of screen `s`: cabinet grid in composition pixels + mask of the cells
 *  inside the group's screens (cabinet size of the first screen of the group). Cached on the group's geometry. */
const groupBoards = new Map();
function stackGroupBoard(p, s) {
  const mem = p.surfaces.filter((x) => x.group === s.group && x.comp);
  if (!mem.length) return null;
  const boxes = mem.map(compBox), sig = s.group + ':' + boxes.map((b) => [b.x, b.y, b.w, b.h, b.rot].join(',')).join(';');
  if (groupBoards.has(sig)) return groupBoards.get(sig);
  let tw = 0, th = 0;
  try { const ti = tileInfo(mem[0]), b = boxes[0], sw = b.rot === 90 || b.rot === 270; tw = sw ? ti.th : ti.tw; th = sw ? ti.tw : ti.th; } catch (_) { /* no cabinets */ }
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  if (!(tw > 0 && th > 0)) { const c = Math.max(8, Math.min(x1 - x0, y1 - y0) / 10); tw = c; th = c; }
  const cols = Math.max(4, Math.min(80, Math.round((x1 - x0) / tw))), rows = Math.max(4, Math.min(60, Math.round((y1 - y0) / th)));
  const xs = Array.from({ length: cols + 1 }, (_, i) => Math.round(x0 + i * (x1 - x0) / cols));
  const ys = Array.from({ length: rows + 1 }, (_, i) => Math.round(y0 + i * (y1 - y0) / rows));
  const inside = (cx, cy) => boxes.some((b) => cx >= b.x && cx < b.x + b.w && cy >= b.y && cy < b.y + b.h);
  const mask = Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => inside((xs[x] + xs[x + 1]) / 2, (ys[y] + ys[y + 1]) / 2)));
  const gb = { ports: [], xs, ys, mask: mask.every((r) => r.every(Boolean)) ? null : mask };
  groupBoards.set(sig, gb); if (groupBoards.size > 32) groupBoards.delete(groupBoards.keys().next().value);
  return gb;
}

/** Effect in a flat frame W × H (a screen or the composition). */
function drawAnimFlat(ctx, W, H, a, t, info) {
  if (FX_TYPES.includes(a.type) || FX_EGGS.includes(a.type)) { drawFx(ctx, W, H, a, t, info); return; }
  const sp = Math.max(0.05, toNum(a.speed, 1));
  const col = a.color || '#fff';
  if (a.type === 'scan') {
    // gradient band transparent -> white, leading edge in the travel direction
    const ph = animPhase(a, t);
    const dir = a.dir || 'lr';
    const horiz = dir !== 'tb' && dir !== 'bt';
    const back = dir === 'rl' || dir === 'bt';
    const L = horiz ? W : H;
    const bw = Math.max(8, L * M_clamp(a.width ?? 0.25, 0.02, 1));
    let lead = ph * (L + bw);                    // leading edge position along travel axis
    if (back) lead = L - lead;
    const tail = back ? lead + bw : lead - bw;
    const g = horiz ? ctx.createLinearGradient(tail, 0, lead, 0) : ctx.createLinearGradient(0, tail, 0, lead);
    g.addColorStop(0, rgba(col, 0));
    g.addColorStop(0.85, rgba(col, 0.75));
    g.addColorStop(1, rgba(col, 1));
    ctx.fillStyle = g;
    const a0 = Math.min(tail, lead), a1 = Math.max(tail, lead);
    if (horiz) ctx.fillRect(a0, 0, a1 - a0, H); else ctx.fillRect(0, a0, W, a1 - a0);
  } else if (a.type === 'bar' || a.type === 'cross') {
    const ph = animPhase(a, t);
    const vert = a.dir === 'tb' || a.dir === 'bt';
    ctx.fillStyle = rgba(col, 0.9);
    // v1.50.310: one thickness for both bars (from the short side), so the cross keeps the same width on a wide frame
    const th = Math.max(4, Math.min(W, H) * 0.03 * M_clamp(a.thick ?? 1, 0.2, 5));
    if (!vert || a.type === 'cross') {
      const x = (a.dir === 'rl') ? W - ph * (W + th) : ph * (W + th) - th;
      ctx.fillRect(x, 0, th, H);
    }
    if (vert || a.type === 'cross') {
      const y = (a.dir === 'bt') ? H - ph * (H + th) : ph * (H + th) - th;
      ctx.fillRect(0, y, W, th);
    }
  } else if (a.type === 'sweep') {
    const ang = (t * sp * Math.PI * 2 / 8) % (Math.PI * 2);
    const R = Math.hypot(W, H);
    ctx.save();
    // v1.50.310: centre of the radar where the user put it (a.cx, a.cy: 0..1 of the frame; middle by default)
    const cx = W * M_clamp(a.cx ?? 0.5, 0, 1), cy = H * M_clamp(a.cy ?? 0.5, 0, 1);
    const R2 = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 4;
    ctx.translate(cx, cy);
    ctx.fillStyle = rgba(col, 0.35);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, Math.max(R2, R * 0), ang - 0.25, ang); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = rgba(col, 0.95); ctx.lineWidth = Math.max(2, Math.min(W, H) * 0.006);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ang) * R2, Math.sin(ang) * R2); ctx.stroke();
    // the centre point
    ctx.fillStyle = rgba(col, 0.95); ctx.beginPath(); ctx.arc(0, 0, Math.max(3, Math.min(W, H) * 0.012), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  } else if (a.type === 'blink') {
    const on = Math.floor(t * sp) % 2 === 0;
    const m = Math.min(W, H) * 0.14;
    ctx.fillStyle = col;
    if (on) { ctx.fillRect(0, 0, m, m); ctx.fillRect(W - m, H - m, m, m); }
    else { ctx.fillRect(W - m, 0, m, m); ctx.fillRect(0, H - m, m, m); }
  }
}

/**
 * Effect through the 3D stage. Each facet of the screen is flat, so the distance to a moving plane is affine in its pixels:
 * the band is a linear gradient along the projection of the travel axis on the facet (exact, also for tilted screens).
 *   scan / bar: plane ⟂ travel axis crossing the extent of all screens; cross: two bars (X and Y);
 *   sweep: vertical plane turning around the centre of the stage (a beam turning like a lighthouse).
 */
function drawAnimStage(ctx, s, a, t, p) {
  const list = stageWorlds(p, t);
  const w = list.get(s.id); if (!w) return;
  const col = a.color || '#fff';
  const ph = animPhase(a, t);
  const bands = [];   // { n: unit normal, tail, lead, solid }
  if (a.type === 'scan' || a.type === 'bar' || a.type === 'cross') {
    const axes = a.type === 'cross' ? [ANIM_AXIS.lr, ANIM_AXIS.tb] : [ANIM_AXIS[a.dir] || ANIM_AXIS.lr];
    // bars: one thickness in metres for both axes (from the shorter extent) — the cross keeps equal bars
    const shortL = Math.min(...axes.map((ax) => { const [lo, hi] = stageExtent(list, ax); return hi - lo; }));
    for (const ax of axes) {
      const [lo, hi] = stageExtent(list, ax), L = hi - lo;
      const bw = a.type === 'scan' ? Math.max(0.05, L * M_clamp(a.width ?? 0.25, 0.02, 1)) : Math.max(0.04, shortL * 0.03 * M_clamp(a.thick ?? 1, 0.2, 5));
      const lead = lo + ph * (L + bw);
      bands.push({ n: ax, tail: lead - bw, lead, solid: a.type !== 'scan' });
    }
  } else if (a.type === 'sweep') {
    const ang = ph * Math.PI * 2;
    const ex = stageExtent(list, ANIM_AXIS.lr), ez = stageExtent(list, ANIM_AXIS.bf);
    const c = [ex[0] + (ex[1] - ex[0]) * M_clamp(a.cx ?? 0.5, 0, 1), 0, ez[0] + (ez[1] - ez[0]) * M_clamp(a.cy ?? 0.5, 0, 1)];
    const n = [Math.cos(ang), 0, Math.sin(ang)];
    const off = dot3(c, n), span = Math.max(ex[1] - ex[0], ez[1] - ez[0]);
    bands.push({ n, tail: off - span * 0.06, lead: off, solid: false });
  }
  for (const f of w.facets) {
    const dw = f.x1 - f.x0, dh = f.y1 - f.y0;
    ctx.save();
    ctx.beginPath(); ctx.rect(f.x0, f.y0, dw, dh); ctx.clip();
    for (const B of bands) {
      // d(x, y) = d00 + gx (x − x0) + gy (y − y0)
      const d00 = dot3(f.p00, B.n), gx = (dot3(f.p10, B.n) - d00) / dw, gy = (dot3(f.p01, B.n) - d00) / dh;
      const g2 = gx * gx + gy * gy;
      const at = (D) => [f.x0 + gx * (D - d00) / g2, f.y0 + gy * (D - d00) / g2];
      if (g2 < 1e-14) {   // facet parallel to the plane: lit as a whole while the band crosses it
        if (d00 >= B.tail && d00 <= B.lead) { const k = B.solid ? 0.9 : 0.15 + 0.85 * (d00 - B.tail) / (B.lead - B.tail); ctx.fillStyle = rgba(col, k); ctx.fillRect(f.x0, f.y0, dw, dh); }
        continue;
      }
      // skip when the band does not reach the facet
      const ds = [d00, d00 + gx * dw, d00 + gy * dh, d00 + gx * dw + gy * dh];
      if (Math.max(...ds) < B.tail || Math.min(...ds) > B.lead) continue;
      const [x0, y0] = at(B.tail), [x1, y1] = at(B.lead);
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      if (B.solid) { g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.001, rgba(col, 0.9)); g.addColorStop(0.999, rgba(col, 0.9)); g.addColorStop(1, rgba(col, 0)); }
      else { g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.85, rgba(col, 0.75)); g.addColorStop(1, rgba(col, 1)); g.addColorStop(1, rgba(col, 0)); }
      ctx.fillStyle = g;
      // gradient pads beyond its ends: limit the fill to the band (polygon of the facet between the two lines)
      const nx = gx / Math.sqrt(g2), ny = gy / Math.sqrt(g2), big = (dw + dh) * 4;
      ctx.beginPath();
      ctx.moveTo(x0 - ny * big, y0 + nx * big); ctx.lineTo(x0 + ny * big, y0 - nx * big);
      ctx.lineTo(x1 + ny * big, y1 - nx * big); ctx.lineTo(x1 - ny * big, y1 + nx * big); ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawAnimCounter(ctx, W, H, a, t) {
  const col = a.color || '#fff';
  const total = Math.max(0, t);
  const mm = Math.floor(total / 60) % 60, ss = Math.floor(total) % 60, ff = Math.floor((total % 1) * 100);
  const txt = `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}:${String(ff).padStart(2, '0')}`;
  const fs = Math.min(H * 0.14, W * 0.1);
  if (fs < 8) return;
  ctx.save();
  ctx.font = `bold ${fs}px "Courier New", Menlo, monospace`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.lineWidth = fs * 0.12; ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
  ctx.strokeText(txt, W / 2, H - fs * 0.25);
  ctx.fillStyle = col;
  ctx.fillText(txt, W / 2, H - fs * 0.25);
  ctx.restore();
}

// ------------------------------------------------------------------ projection screens: alignment patterns
// Drawn in screen pixels. The projector rasters come from the slices of the screen (one output = one projector, as
// made by the blend wizard): outline + name + resolution, soft-edge zones with their width. Projector colour = the
// projector feeding that output (3D view), else a fixed palette.
const PJ_PAL = ['#4F8BFF', '#FFB020', '#2EE6A8', '#FF5DA2', '#B98CFF', '#5FD3FF', '#FF7A45', '#C6F432'];
function projZones(p, s) {
  if (!p) return [];
  return slicesOfSurface(p, s.id).map((sl, i) => {
    const o = (p.outputs || []).find((x) => x.id === sl.out);
    const pj = (p.projectors || []).find((x) => x.out && x.out === sl.out);
    return { x: sl.src.x, y: sl.src.y, w: sl.src.w, h: sl.src.h, blend: sl.blend || {}, name: pj ? pj.name : (o ? o.name : 'OUT ' + (i + 1)),
      res: o ? `${o.w} × ${o.h}` : `${sl.src.w} × ${sl.src.h}`, color: (pj && pj.color) || PJ_PAL[i % PJ_PAL.length] };
  });
}
function projZonesKey(p, s) { return projZones(p, s).map((z) => [z.x, z.y, z.w, z.h, z.blend.l, z.blend.r, z.blend.t, z.blend.b, z.name, z.res, z.color]); }
/** Grid cell (px): a round value giving about 8–9 cells over the screen height, lines laid out from the centre. */
function projCell(W, H) {
  const want = Math.min(W, H) / 8.5;
  const nice = [16, 20, 24, 30, 32, 40, 48, 50, 60, 64, 80, 96, 100, 120, 128, 150, 160, 192, 200, 240, 250, 256, 300, 320, 384, 400, 480, 500, 512, 600, 640, 768, 800, 960, 1000, 1024];
  return nice.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a), nice[0]);
}
function drawProjPattern(ctx, s, st, p) {
  const W = s.w, H = s.h, base = Math.min(W, H), cx = W / 2, cy = H / 2;
  const lw = Math.max(1, Math.round(base / 1080));
  const cell = projCell(W, H), major = 4;
  const zones = projZones(p, s);
  const mode = s.pattern;
  const font = (px, b = true) => `${b ? '700 ' : ''}${Math.max(8, Math.round(px))}px ${fontStack(st.fontFamily)}`;
  ctx.save();
  // background
  ctx.fillStyle = mode === 'projfocus' ? '#202020' : '#000000';
  ctx.fillRect(0, 0, W, H);
  // projector zones tinted (blend view): additive, so overlaps read brighter like on the screen
  if (mode === 'projblend') {
    ctx.globalCompositeOperation = 'lighter';
    for (const z of zones) { ctx.fillStyle = rgba(z.color, 0.34); ctx.fillRect(z.x, z.y, z.w, z.h); }
    ctx.globalCompositeOperation = 'source-over';
  }
  // grid from the centre: minor every cell, major every 4 cells
  const lines = (step, axisLen, c) => { const a = []; for (let v = c % step; v <= axisLen + 0.5; v += step) a.push(Math.round(v)); return a; };
  const gx = lines(cell, W, cx), gy = lines(cell, H, cy);
  const isMajor = (v, c) => Math.round(Math.abs(v - c) / cell) % major === 0;
  ctx.lineWidth = lw;
  for (const pass of [0, 1]) {
    ctx.beginPath();
    for (const x of gx) if (isMajor(x, cx) === !!pass) { ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); }
    for (const y of gy) if (isMajor(y, cy) === !!pass) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
    ctx.strokeStyle = pass ? 'rgba(255,255,255,0.85)' : (mode === 'projfocus' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.42)');
    ctx.lineWidth = pass ? lw * 2 : lw;
    ctx.stroke();
  }
  // cell references along the edges (A, B, C… / 1, 2, 3…) — call out a grid square on the radio
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.font = font(cell * 0.16, false); ctx.textBaseline = 'top';
  const colName = (i) => (i >= 26 ? String.fromCharCode(65 + Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));
  const xs = [0, ...gx.filter((x) => x > 0 && x < W), W], ys = [0, ...gy.filter((y) => y > 0 && y < H), H];
  if (cell >= 48) {
    xs.slice(0, -1).forEach((x, i) => { if (xs[i + 1] - x > cell * 0.4) { ctx.textAlign = 'center'; ctx.fillText(colName(i), (x + xs[i + 1]) / 2, lw * 4); } });
    ys.slice(0, -1).forEach((y, i) => { if (ys[i + 1] - y > cell * 0.4) { ctx.textAlign = 'left'; ctx.fillText(String(i + 1), lw * 5, (y + ys[i + 1]) / 2 - cell * 0.08); } });
  }
  // geometry: diagonals, centre cross, circles (keystone / warp check), border, corner L marks
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = lw;
  ctx.setLineDash([lw * 10, lw * 8]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W, H); ctx.moveTo(W, 0); ctx.lineTo(0, H); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = lw * 2;
  ctx.beginPath(); ctx.arc(cx, cy, H * 0.47, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = lw;
  ctx.beginPath(); ctx.arc(cx, cy, H * 0.25, 0, Math.PI * 2); ctx.stroke();
  for (const qx of [W * 0.25, W * 0.75]) if (W / H > 1.6) { ctx.beginPath(); ctx.arc(qx, cy, H * 0.22, 0, Math.PI * 2); ctx.stroke(); }
  const ca = cell * 0.6;
  ctx.lineWidth = lw * 3; ctx.strokeStyle = '#FF2D55';
  ctx.beginPath(); ctx.moveTo(cx - ca, cy); ctx.lineTo(cx + ca, cy); ctx.moveTo(cx, cy - ca); ctx.lineTo(cx, cy + ca); ctx.stroke();
  ctx.lineWidth = lw * 2; ctx.strokeStyle = '#FFFFFF'; ctx.strokeRect(lw, lw, W - 2 * lw, H - 2 * lw);
  const L = cell * 0.9; ctx.lineWidth = lw * 4; ctx.strokeStyle = '#00E5FF';
  ctx.beginPath();
  for (const [x, y, dx, dy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) { const ix = x + dx * lw * 2, iy = y + dy * lw * 2; ctx.moveTo(ix + dx * L, iy); ctx.lineTo(ix, iy); ctx.lineTo(ix, iy + dy * L); }
  ctx.stroke();
  // focus: resolution wedges and 1 px line pairs at each major intersection
  if (mode === 'projfocus') {
    const r = cell * 0.42;
    for (const x of gx) for (const y of gy) {
      if (!isMajor(x, cx) || !isMajor(y, cy) || x <= 0 || y <= 0 || x >= W || y >= H) continue;
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = '#FFFFFF';
      for (let k = 0; k < 24; k += 2) { const a0 = k * Math.PI / 12, a1 = (k + 1) * Math.PI / 12; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill(); }
      ctx.restore();
    }
    // line-pair patches: 1, 2, 3 px black / white
    const pw = cell * 1.2, ph = cell * 0.5;
    [1, 2, 3].forEach((n, i) => {
      const x0 = cx - pw * 1.6 + i * pw * 1.1, y0 = cy + H * 0.3;
      if (y0 + ph > H) return;
      for (let x = 0; x < pw; x += n * 2) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round(x0 + x), Math.round(y0), n, Math.round(ph)); }
      for (let y = 0; y < ph; y += n * 2) { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(Math.round(x0), Math.round(y0 + ph + cell * 0.1 + y), Math.round(pw), n); }
    });
  }
  // projector rasters: outline, soft-edge zones, name + resolution
  for (const z of zones) {
    const bl = z.blend;
    // soft edges: ramp (blend view) or hatch + width
    for (const side of ['l', 'r', 't', 'b']) {
      const bw = +bl[side] || 0; if (!bw) continue;
      const r = side === 'l' ? [z.x, z.y, bw, z.h] : side === 'r' ? [z.x + z.w - bw, z.y, bw, z.h] : side === 't' ? [z.x, z.y, z.w, bw] : [z.x, z.y + z.h - bw, z.w, bw];
      ctx.save(); ctx.beginPath(); ctx.rect(...r); ctx.clip();
      if (mode === 'projblend') {
        const g = side === 'l' ? ctx.createLinearGradient(r[0], 0, r[0] + r[2], 0) : side === 'r' ? ctx.createLinearGradient(r[0] + r[2], 0, r[0], 0) : side === 't' ? ctx.createLinearGradient(0, r[1], 0, r[1] + r[3]) : ctx.createLinearGradient(0, r[1] + r[3], 0, r[1]);
        g.addColorStop(0, rgba(z.color, 0)); g.addColorStop(1, rgba(z.color, 0.55));
        ctx.fillStyle = g; ctx.fillRect(...r);
      } else {
        ctx.strokeStyle = rgba(z.color, 0.55); ctx.lineWidth = lw * 2;
        ctx.beginPath();
        const step = Math.max(8, cell * 0.18);
        for (let d = -r[3]; d < r[2]; d += step) { ctx.moveTo(r[0] + d, r[1] + r[3]); ctx.lineTo(r[0] + d + r[3], r[1]); }
        ctx.stroke();
      }
      ctx.restore();
      // width label, centred in the zone (vertical text for side zones) — once per overlap: the left / top neighbour
      // carries it, unless this raster has no neighbour on that side
      const twin = zones.some((o) => o !== z && (side === 'r' ? Math.abs(o.x - (z.x + z.w - bw)) < 2 && +o.blend.l > 0 : side === 'b' ? Math.abs(o.y - (z.y + z.h - bw)) < 2 && +o.blend.t > 0 : false));
      if (twin) continue;
      ctx.save();
      ctx.fillStyle = z.color; ctx.font = font(Math.min(cell * 0.22, (side === 'l' || side === 'r' ? bw : r[3]) * 0.5)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.translate(r[0] + r[2] / 2, r[1] + r[3] / 2);
      if (side === 'l' || side === 'r') ctx.rotate(-Math.PI / 2);
      ctx.fillText(`BLEND ${bw} px`, 0, 0);
      ctx.restore();
    }
    ctx.strokeStyle = z.color; ctx.lineWidth = lw * 4; ctx.setLineDash([lw * 18, lw * 8]);
    ctx.strokeRect(z.x + lw * 2, z.y + lw * 2, z.w - lw * 4, z.h - lw * 4);
    ctx.setLineDash([]);
    // tag: name + resolution, top of the raster (after the blend zone)
    const tx = z.x + (+bl.l || 0) + cell * 0.25, ty = z.y + (+bl.t || 0) + cell * 0.45;
    const fs1 = Math.max(12, Math.min(cell * 0.42, z.w * 0.05)), fs2 = fs1 * 0.55;
    ctx.font = font(fs1); const w1 = ctx.measureText(z.name).width;
    ctx.font = font(fs2, false); const w2 = ctx.measureText(z.res).width;
    const bwid = Math.max(w1, w2) + fs1 * 0.8, bh = fs1 * 1.95;
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(tx, ty, bwid, bh);
    ctx.fillStyle = z.color; ctx.fillRect(tx, ty, fs1 * 0.18, bh);
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF'; ctx.font = font(fs1); ctx.fillText(z.name, tx + fs1 * 0.45, ty + fs1 * 0.18);
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = font(fs2, false); ctx.fillText(z.res, tx + fs1 * 0.45, ty + fs1 * 1.25);
  }
  ctx.restore();
}
