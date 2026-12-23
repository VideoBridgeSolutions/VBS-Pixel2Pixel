// Front-view sheets of the technical file (v1.50.203): the LED screens as seen from the audience, drawn in vector (SVG)
// on one page each for DATA, POWER and a SUMMARY, with a truss and its hoist points above the flown screens and a title
// block (cartouche) at the bottom — the kind of drawing the video departments hand out on a job.
// Style, title block and colours come from the export options (p.docExport.front / layout), themselves taken from the
// user's defaults when the project has none.
import {
  tileInfo, dataChain, powerChain, portLabels, surfaceMeters, frameOf, circuitNumbers, circuitWay, circuitMultiTag, hasDistros, surfaceStats,
  procModelLabel, scopeProject
} from './model.js';
import { tagValues, fillTags } from './doctags.js';

export const FRONT_DEFAULTS = {
  pages: { data: true, power: true, summary: true },
  style: 'simple',          // 'simple' = one arrow per straight run, 'detail' = cabinet by cabinet
  colors: 'roles',          // data: 'roles' = main / backup colours, 'ports' = one colour per port
  place: 'side',            // 'side' = side by side on one line, '3d' = positions of the 3D stage, 'comp' = composition
  truss: 'auto',            // 'auto' = above flown screens, 'all', 'none'
  hoistM: 1.2,              // ≈ distance between two hoist points (m)
  spares: 0,                // spare cabinets, % of each model (rounded up)
  grid: '#e46a6a', colMain: '#1f9d55', colBackup: '#e03a3e',
  powerColors: ['#1f6fe0', '#d6246e', '#1f9d55', '#e07b00', '#7b3fe4', '#0aa3a3', '#8a6d1f', '#c0392b'],
  portColors: ['#1f6fe0', '#e03a3e', '#1f9d55', '#e07b00', '#7b3fe4', '#0aa3a3', '#c0392b', '#2c3e50', '#d6246e', '#5d8a00'],
  kicker: '- Vidéo -',
  cartouche: true,
  band: { l: '{projet}', c: '{planche}', r: '{bandeau}', e: '{indice}' },   // v1.50.204: band texts (tags)
  line: 1,                  // thickness of the cable arrows (× auto)
  // v1.50.207: drawing look — 'band' header or 'pill' (label top left, sheet title top right), port names as text or tags,
  // filled screens, screen name above / below, rows by screen group with their titles, black cables (colour on the tags)
  header: 'band', pillText: '', labels: 'text', fill: false, fillData: '#f3dede', fillPower: '#d4e9f1', gridData: '', gridPower: '',
  namePos: 'top', groups: false, mono: false, seps: true, accent: '#e0201b',
  keepShape: true,          // v1.50.207 side by side: the screens of one group keep their arrangement (composition / 3D) as one block
  perSheet: 'auto'          // v1.50.206 side by side: 'auto' = rows + extra sheets when too small, 'all' = one sheet, 'one' = one screen per sheet
};

// v1.50.204: theme of the technical file (layout.theme) and fonts available offline
export const FONT_STACKS = {
  sans: '-apple-system, "Segoe UI", Helvetica, Arial, sans-serif', helvetica: 'Helvetica, Arial, sans-serif', arial: 'Arial, Helvetica, sans-serif',
  verdana: 'Verdana, Geneva, sans-serif', tahoma: 'Tahoma, Verdana, sans-serif', trebuchet: '"Trebuchet MS", Helvetica, sans-serif',
  georgia: 'Georgia, "Times New Roman", serif', times: '"Times New Roman", Times, serif', mono: 'Consolas, Menlo, "Courier New", monospace'
};
export const THEME_DEFAULTS = { font: 'sans', scale: 1, band: '#2b2d31', bandText: '#ffffff', text: '#15171a' };
export const themeOf = (LY) => ({ ...THEME_DEFAULTS, ...((LY && LY.theme) || {}) });

/** v1.50.207: looks of the sheets — applied as a whole by the wizard. */
export const FRONT_LOOKS = {
  band: { header: 'band', labels: 'text', fill: false, namePos: 'top', groups: false, mono: false, seps: true, style: 'simple', truss: 'auto', colMain: '#1f9d55', colBackup: '#e03a3e', grid: '#e46a6a', gridData: '', gridPower: '' },
  plan: { header: 'pill', labels: 'tags', fill: true, namePos: 'bottom', groups: true, mono: true, seps: false, style: 'detail', truss: 'none', colMain: '#16a34a', colBackup: '#8a8f98', grid: '#a33a3a', gridData: '#a33a3a', gridPower: '#2f6f86' }
};
/** v1.50.207: compact title block — logo + one line of information (date, author, page) + the title, on the right of the sheet. */
export function compactCart(t) {
  return { h: 20, head: '', left: 38, cols: [
    { kind: 'logo', w: 16 },
    { kind: 'info', w: 84, top: [[t('fv.modDate'), '{date}'], [t('fv.author'), '{design}'], [t('fv.page'), '{page} / {pages}']], text: '{projet}' }
  ] };
}
/** Default title block (layout.cart): columns with a kind, a width (%) and their content (tags). */
export function defaultCart(t) {
  return {
    h: 25, head: '{projet} · {dossier}',
    cols: [
      { kind: 'logo', w: 13, foot: '{societe}' },
      { kind: 'rows', w: 17, rows: [[t('fv.show'), '{projet}'], [t('fv.venue'), '{lieu}'], [t('fv.date'), '{dates}'], [t('fv.prod'), '{client}']] },
      { kind: 'text', w: 30, head: t('fv.contacts'), text: '{contacts}', size: 'm' },
      { kind: 'rows', w: 13, rows: [[t('fv.design'), '{design}'], [t('fv.rev'), '{indice}'], [t('fv.printed'), '{date}']] },
      { kind: 'text', w: 27, text: '{dalles_detail}\n{spare} × spare', size: 'l', color: 'accent', foot: '{planche}' }
    ]
  };
}
export const cartOf = (LY, t) => { const c = LY && LY.cart; return c && Array.isArray(c.cols) && c.cols.length ? c : defaultCart(t); };

/** Lines of a text with tags: a line whose tags are all empty is dropped ("{spare} × spare" without spare). */
export function tagLines(text, vals) {
  return String(text || '').split(/\n/).map((l) => {
    const tags = l.match(/\{[a-z0-9_]+(\|[^}]*)?\}/gi) || [];
    const f = fillTags(l, vals).trim();
    if (tags.length && tags.every((tg) => !fillTags(tg, vals).trim())) return null;
    return f;
  }).flatMap((l) => (l == null ? [] : l.split(/\n/))).filter((l, i, a) => l !== '' || (i > 0 && i < a.length - 1));
}
/** "a · {x} · b" → the segments whose tags are all empty are dropped. */
export function tagSegments(text, vals) {
  return String(text || '').split(/\s*·\s*/).map((sg) => {
    const tags = sg.match(/\{[a-z0-9_]+(\|[^}]*)?\}/gi) || [];
    if (tags.length && tags.every((tg) => !fillTags(tg, vals).trim())) return '';
    return fillTags(sg, vals).replace(/\n/g, ' ').trim();
  }).filter(Boolean).join(' · ');
}
/** Cuts a text into lines of at most maxW mm for a font size fs (mm), ≈ 0.52 fs per character. */
const wrap = (txt, maxW, fs) => {
  const per = Math.max(4, Math.floor(maxW / (fs * 0.52))), out = [];
  for (const para of String(txt).split(/\n/)) {
    let cur = '';
    for (const w of para.split(/\s+/)) { if (!cur) cur = w; else if ((cur + ' ' + w).length <= per) cur += ' ' + w; else { out.push(cur); cur = w; } }
    out.push(cur);
  }
  return out.map((l) => (l.length > per ? l.slice(0, per - 1) + '…' : l));
};
export const frontOptions = (O) => ({ ...FRONT_DEFAULTS, ...((O && O.front) || {}), pages: { ...FRONT_DEFAULTS.pages, ...(((O && O.front) || {}).pages || {}) } });

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const r2 = (v) => Math.round(v * 100) / 100;

// title block (v1.50.204): columns of the user's layout (layout.cart), every text with tags
function cartG(p, O, ctx, { W, y, h, vals: V2, CART, TH, TS, LY }) {
  const XL = Math.max(0, Math.min(70, +CART.left || 0)) / 100 * W, WW = W - XL;      // v1.50.207: title block on the right part only
  const cols = CART.cols.filter((c) => c && +c.w > 0), tw = cols.reduce((a, c) => a + +c.w, 0) || 1;
  const acc = /^#[0-9a-f]{6}$/i.test(LY.color || '') && LY.color.toLowerCase() !== '#15171a' ? LY.color : '#1f5fbf';
  const headTxt = tagSegments(CART.head, V2), hh = headTxt ? 3.4 : 0;
  let g = `<g transform="translate(${r2(XL)} ${r2(y)})"><rect x="0" y="0" width="${r2(WW)}" height="${h}" fill="#fff" stroke="#333" stroke-width="0.35"/>`;
  if (hh) g += `<rect x="0" y="0" width="${r2(WW)}" height="${hh}" fill="${TH.band}"/><text x="${r2(WW / 2)}" y="2.45" text-anchor="middle" font-size="${r2(2.3 * TS)}" fill="${TH.bandText}">${esc(headTxt)}</text>`;
  let x = 0;
  for (const c of cols) {
    const cw = (+c.w / tw) * WW, pad = 2, inner = cw - 2 * pad;
    if (x > 0) g += `<path d="M${r2(x)} ${hh}V${h}" stroke="#333" stroke-width="0.25"/>`;
    const foot = c.foot ? tagSegments(c.foot, V2) : '', footH = foot ? 3.4 : 0;
    let yy = hh + 3.4;
    const head = c.head ? tagSegments(c.head, V2) : '';
    if (head && c.kind !== 'logo') { g += `<text x="${r2(x + pad)}" y="${r2(yy)}" font-size="${r2(2 * TS)}" fill="#777">${esc(head)}</text>`; yy += 3.4; }
    const room = h - footH - 1;
    if (c.kind === 'logo' || c.kind === 'clientLogo') {
      const src = c.kind === 'logo' ? ctx.logo : LY.clientLogo;
      if (src) g += `<image href="${src}" x="${r2(x + pad)}" y="${r2(hh + 1.6)}" width="${r2(inner)}" height="${r2(Math.max(2, h - hh - footH - 3))}" preserveAspectRatio="xMidYMid meet"/>`;
    } else if (c.kind === 'info') {                // v1.50.207: one line of label · value cells, then the title
      const top = (c.top || []).filter((x) => x && (x[0] || x[1])), th = Math.max(5, (h - hh) * 0.38), fs = 2.2 * TS;
      if (top.length) {
        const cwi = cw / top.length;
        top.forEach(([lb, v0], ti) => {
          const cx0 = x + ti * cwi; if (ti) g += `<path d="M${r2(cx0)} ${hh}V${r2(hh + th)}" stroke="#333" stroke-width="0.25"/>`;
          const lab = lb ? fillTags(lb, V2) : '', v = tagSegments(v0, V2);
          if (lab) g += `<text x="${r2(cx0 + pad)}" y="${r2(hh + th * 0.64)}" font-size="${r2(fs)}" font-weight="700" fill="${TH.text}">${esc(lab)}</text>`;
          if (v) g += `<text x="${r2(cx0 + cwi - pad)}" y="${r2(hh + th * 0.64)}" text-anchor="end" font-size="${r2(fs)}" fill="${TH.text}">${esc(wrap(v, cwi * (lab ? 0.5 : 0.9), fs)[0])}</text>`;
        });
        g += `<path d="M${r2(x)} ${r2(hh + th)}H${r2(x + cw)}" stroke="#333" stroke-width="0.25"/>`;
      }
      const big = tagLines(c.text, V2).join(' · '), bfs = Math.min(3.4 * TS, (h - hh - th) * 0.42);
      if (big) g += `<text x="${r2(x + pad + 1)}" y="${r2(hh + th + (h - hh - th) / 2 + bfs * 0.36)}" font-size="${r2(bfs)}" font-weight="700" fill="${TH.text}">${esc(wrap(big, inner, bfs)[0])}</text>`;
    } else if (c.kind === 'rows') {
      const fs = 2.3 * TS;
      for (const [lb, v0] of (c.rows || [])) {
        const v = tagSegments(v0, V2); if (!v || yy > room) continue;
        const lab = lb ? fillTags(lb, V2) : '';
        if (lab) g += `<text x="${r2(x + pad)}" y="${r2(yy)}" font-size="${r2(2 * TS)}" fill="#777">${esc(lab)}</text>`;
        const vt = wrap(v, lab ? inner * 0.62 : inner, fs)[0];
        g += `<text x="${r2(lab ? x + cw - pad : x + pad)}" y="${r2(yy)}" ${lab ? 'text-anchor="end"' : ''} font-size="${r2(fs)}" fill="${TH.text}">${esc(vt)}</text>`;
        yy += 3.6 * TS;
      }
    } else {                                   // text: free lines with tags
      const fs = ({ s: 2, m: 2.3, l: 2.7, xl: 3.4 })[c.size || 'm'] * TS, col = c.color === 'accent' ? acc : TH.text;
      const lines = tagLines(c.text, V2).flatMap((l) => wrap(l, inner, fs));
      const lh = fs * 1.45;
      if (yy === hh + 3.4) yy = hh + 1 + fs * 1.3;
      for (const l of lines) { if (yy > room) break; g += `<text x="${r2(c.align === 'center' ? x + cw / 2 : c.align === 'right' ? x + cw - pad : x + pad)}" y="${r2(yy)}"${c.align === 'center' ? ' text-anchor="middle"' : c.align === 'right' ? ' text-anchor="end"' : ''} font-size="${r2(fs)}"${c.bold ? ' font-weight="700"' : ''} fill="${col}">${esc(l)}</text>`; yy += lh; }
    }
    if (foot) g += `<text x="${r2(c.kind === 'logo' || c.kind === 'clientLogo' ? x + cw / 2 : x + cw - pad)}" y="${r2(h - 2.2)}" text-anchor="${c.kind === 'logo' || c.kind === 'clientLogo' ? 'middle' : 'end'}" font-size="${r2(2.4 * TS)}" font-weight="700" fill="#222">${esc(wrap(foot, inner, 2.4 * TS)[0])}</text>`;
    x += cw;
  }
  return g + '</g>';
}

/** v1.50.204: the title block alone, as an SVG of W × h mm (repeated at the bottom of every page when layout.cartAll). */
export function cartoucheSvg(p, O, ctx, W) {
  const t = ctx.t, LY = (O && O.layout) || {}, TH = themeOf(LY), CART = cartOf(LY, t), TS = Math.max(0.7, Math.min(1.5, +TH.scale || 1));
  const h = Math.max(12, Math.min(60, +CART.h || 25)), FONT = FONT_STACKS[TH.font] || FONT_STACKS.sans;
  const vals = { ...tagValues(scopeProject(p, O.scope), O, { t, appVersion: ctx.appVersion, company: ctx.company, companyContact: LY.contact }), planche: ctx.sheet || '', ...(ctx.indice ? { indice: ctx.indice } : {}), page: '\u0001', pages: '\u0002' };
  // {page} / {pages}: filled by Chromium in the PDF footer (classes pageNumber / totalPages), "n" / "N" in the preview
  const pn = ctx.preview ? ['n', 'N'] : ['<tspan class="pageNumber"></tspan>', '<tspan class="totalPages"></tspan>'];
  const g = cartG(p, O, ctx, { W, y: 0.2, h, vals, CART, TH, TS, LY }).replace(/\u0001/g, pn[0]).replace(/\u0002/g, pn[1]);
  return { h, svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h + 0.4}" width="${W}mm" height="${r2(h + 0.4)}mm" font-family='${FONT}' style="display:block">${g}</svg>` };
}
export const cartHeight = (LY, t) => Math.max(12, Math.min(60, +cartOf(LY, t).h || 25));

/** Spare cabinets per panel model: [{ k, tiles, spare }]. */
export function spareList(p, pct) {
  const m = new Map();
  for (const s of p.surfaces) {
    if (s.kind === 'proj') continue;
    const k = s.panel ? `${s.panel.brand} ${s.panel.model}` : '—';
    const pn = s.panel, dim = pn && pn.cabW ? (pn.frame ? `${Math.round(pn.cabW / pn.frame.c)} × ${Math.round(pn.cabH / pn.frame.r)}` : `${pn.cabW} × ${pn.cabH}`) : '';
    const e = m.get(k) || { k, dim, tiles: 0 }; e.tiles += surfaceStats(p, s).tiles || 0; m.set(k, e);
  }
  return [...m.values()].map((e) => ({ ...e, spare: pct > 0 ? Math.ceil(e.tiles * pct / 100) : 0 }));
}

/** Cables of a chain as straight runs: units = cabinets (or the cabinets of one pre-cabled frame together). */
function chainRuns(s, tiles) {
  const f = frameOf(s), units = [];
  for (const t of tiles) {
    const k = f ? Math.floor(t.c / f.c) + ',' + Math.floor(t.r / f.r) : t.c + ',' + t.r;
    const u = units[units.length - 1];
    if (u && u.k === k) u.tiles.push(t);
    else units.push({ k, tiles: [t], gc: f ? Math.floor(t.c / f.c) : t.c, gr: f ? Math.floor(t.r / f.r) : t.r });
  }
  for (const u of units) { u.c = u.tiles.reduce((a, t) => a + t.c + 0.5, 0) / u.tiles.length; u.r = u.tiles.reduce((a, t) => a + t.r + 0.5, 0) / u.tiles.length; }
  if (units.length < 2) return { units, runs: units.length ? [{ a: 0, b: 0 }] : [] };
  const step = (i) => [units[i].gc - units[i - 1].gc, units[i].gr - units[i - 1].gr];
  const runs = [];
  for (let i = 0; i < units.length - 1;) {
    const d = step(i + 1); let j = i + 1;
    while (j + 1 < units.length) { const e = step(j + 1); if (e[0] !== d[0] || e[1] !== d[1]) break; j++; }
    runs.push({ a: i, b: j, jump: Math.abs(d[0]) + Math.abs(d[1]) !== 1 });
    i = j;
  }
  // a single step between two longer runs is a turn (drawn as a thin link), as is a jump
  return { units, runs: runs.map((r, i) => ({ ...r, turn: r.jump || (r.b - r.a === 1 && i > 0 && i < runs.length - 1 && (runs[i - 1].b - runs[i - 1].a) > 1 && (runs[i + 1].b - runs[i + 1].a) > 1) })) };
}

/** Layout of the screens in metres: [{ s, x, y, w, h }] (y down, top of the drawing = highest point). */
function placeScreens(p, F) {
  const leds = p.surfaces.filter((s) => s.kind !== 'proj' && s.visible !== false && (!F.only || !F.only.length || F.only.includes(s.id)));
  const dims = leds.map((s) => { const m = surfaceMeters(p, s); return { s, w: m.w, h: m.h, m }; });
  if (!dims.length) return [];
  const placed3d = dims.every((d) => d.s.stage && d.s.stage.placed);
  if (F.place === '3d' && placed3d) return dims.map((d) => ({ ...d, x: d.s.stage.x - d.w / 2, y: -(d.s.stage.y + d.h / 2) }));
  if (F.place === 'comp') return dims.map((d) => ({ ...d, x: d.s.comp.x * d.m.mx, y: d.s.comp.y * d.m.my }));
  // side by side, tops aligned, in the order of the stage (left → right) or of the list
  const order = placed3d ? dims.slice().sort((a, b) => a.s.stage.x - b.s.stage.x) : dims;
  const gap = Math.max(0.8, 0.12 * Math.max(...dims.map((d) => d.w)));
  // v1.50.207: the screens of one group drawn together, at their relative positions (3D if all placed, else composition)
  let items = order;
  if (F.keepShape !== false) {
    const byG = new Map(); items = [];
    for (const d of order) {
      const g = d.s.group || '';
      if (!g) { items.push(d); continue; }
      if (!byG.has(g)) { const it = { group: g, list: [] }; byG.set(g, it); items.push(it); }
      byG.get(g).list.push(d);
    }
    items = items.map((it) => {
      if (!it.list) return it;
      if (it.list.length === 1) return it.list[0];
      // screens of a group simply side by side, tops aligned (PODS, ROBOTS…): a category, not an assembly
      const ys = it.list.map((d) => d.s.comp.y), hs = it.list.map((d) => d.s.h);
      const mixed = it.list.every((d) => d.s.mix && d.s.mix === it.list[0].s.mix);   // v1.50.208: sections of one cut screen = always one block
      if (!mixed && Math.max(...ys) - Math.min(...ys) <= 2 && Math.max(...hs) - Math.min(...hs) <= 2) return it.list;
      const in3d = it.list.every((d) => d.s.stage && d.s.stage.placed);
      const pos = it.list.map((d) => (in3d ? { d, x: d.s.stage.x - d.w / 2, y: -(d.s.stage.y + d.h / 2) } : { d, x: d.s.comp.x * d.m.mx, y: d.s.comp.y * d.m.my }));
      const x0 = Math.min(...pos.map((q) => q.x)), y0 = Math.min(...pos.map((q) => q.y));
      const w = Math.max(...pos.map((q) => q.x + q.d.w)) - x0, h = Math.max(...pos.map((q) => q.y + q.d.h)) - y0;
      return { s: it.list[0].s, w, h, m: it.list[0].m, name: it.group, members: pos.map((q) => ({ d: q.d, dx: q.x - x0, dy: q.y - y0 })) };
    }).flat();
  }
  let x = 0; const out = items.map((d) => { const o = { ...d, x, y: 0 }; x += d.w + gap; return o; }); out.side = true; return out;
}

// v1.50.206: side by side on several rows (and sheets) — many screens no longer end up as a thin unreadable line
/** Rows of a list (order kept), widths balanced. */
function packRows(items, r) {
  const tot = items.reduce((a, d) => a + d.w, 0), rows = [];
  let cur = [], acc = 0;
  items.forEach((d, i) => {
    if (cur.length && rows.length < r - 1 && (acc + d.w / 2 > tot * (rows.length + 1) / r || items.length - i <= r - rows.length - 1)) { rows.push(cur); cur = []; }
    cur.push(d); acc += d.w;
  });
  rows.push(cur);
  return rows;
}
/** Best number of rows: largest scale (mm per metre) with the rooms (mm) above / below each row. */
function sideLayout(items, AW, AH, room, gapMm) {
  let best = null;
  for (let r = 1; r <= Math.min(items.length, 12); r++) {
    const rows = packRows(items, r);
    let k = Infinity;
    for (const row of rows) k = Math.min(k, (AW - gapMm * (row.length - 1)) / Math.max(0.01, row.reduce((a, d) => a + d.w, 0)));
    const hs = rows.reduce((a, row) => a + Math.max(...row.map((d) => d.h)), 0), blk = rows.filter((row) => row.some((d) => d.members)).length;
    k = Math.min(k, (AH - rows.length * room - blk * 6) / Math.max(0.01, hs));
    if (k > 0 && (!best || k > best.k * 1.02)) best = { k, rows };
  }
  return best || { k: 1, rows: [items] };
}
/** Sheets of the front views: [{ boxes (metres, X = m · k), k, ox, oy, seps: [{ x, y0, y1 } mm] }]. */
function frontSets(boxes, F, area, R) {
  const room = R.topRoom + R.botRoom, AW = area.w - 2 * R.sideRoom, gapMm = 7;
  if (!boxes.side) {                                         // 3D stage / composition: real positions, one sheet
    const minX = Math.min(...boxes.map((b) => b.x)), maxX = Math.max(...boxes.map((b) => b.x + b.w));
    const minY = Math.min(...boxes.map((b) => b.y)), maxY = Math.max(...boxes.map((b) => b.y + b.h));
    const k = Math.min(AW / Math.max(0.1, maxX - minX), (area.h - room) / Math.max(0.1, maxY - minY));
    return [{ boxes, k, ox: area.x + (area.w - (maxX - minX) * k) / 2 - minX * k, oy: area.y + R.topRoom - minY * k, seps: [], titles: [] }];
  }
  const TITLE = 6;                                            // v1.50.207: room of a group title (mm)
  const byGroup = F.groups && boxes.some((b) => b.s.group);
  const groupLayout = (items) => {                            // one row per group at first, a group splits when that helps the scale
    const gs = [], map = new Map();
    for (const d of items) { const g = d.s.group || ''; if (!map.has(g)) { map.set(g, []); gs.push(g); } map.get(g).push(d); }
    const rc = gs.map(() => 1);
    const ev = () => {
      const rows = gs.flatMap((g, gi) => packRows(map.get(g), rc[gi]).map((row, ri) => ({ row, title: ri === 0 ? g : '' })));
      let k = Infinity; for (const R0 of rows) k = Math.min(k, (AW - gapMm * (R0.row.length - 1)) / Math.max(0.01, R0.row.reduce((a, d) => a + d.w, 0)));
      const hs = rows.reduce((a, R0) => a + Math.max(...R0.row.map((d) => d.h)), 0), titles = rows.filter((R0) => R0.title).length;
      return { k: Math.min(k, (area.h - rows.length * room - titles * TITLE) / Math.max(0.01, hs)), rows };
    };
    let best = ev();
    for (let it = 0; it < 30; it++) {
      let moved = false;
      for (let gi = 0; gi < gs.length; gi++) { if (rc[gi] >= map.get(gs[gi]).length) continue; rc[gi]++; const e = ev(); if (e.k > best.k * 1.02) { best = e; moved = true; } else rc[gi]--; }
      if (!moved) break;
    }
    return best;
  };
  const layout = (items) => {
    const L0 = byGroup ? groupLayout(items) : (() => { const r = sideLayout(items, AW, area.h, room, gapMm); return { k: r.k, rows: r.rows.map((row) => ({ row, title: '' })) }; })();
    const k = L0.k, rows = L0.rows.map((R0) => R0.row), tits = L0.rows.map((R0) => R0.title);
    const total = rows.reduce((a, row, i) => a + k * Math.max(...row.map((d) => d.h)) + room + (tits[i] || row.some((d) => d.members) ? TITLE : 0), 0);
    let y = area.y + Math.max(0, (area.h - total) / 2);
    const out = [], seps = [], titles = [];
    for (const [ri, row] of rows.entries()) {
      if (tits[ri]) { titles.push({ x: area.x + R.sideRoom, y: y + 4.2, txt: tits[ri] }); y += TITLE; }
      else if (row.some((d) => d.members)) y += TITLE;          // room for the names of the blocks
      const rh = k * Math.max(...row.map((d) => d.h)), xw = k * row.reduce((a, d) => a + d.w, 0) + gapMm * (row.length - 1);
      let x = area.x + (area.w - xw) / 2;
      row.forEach((d, i) => {
        if (i) seps.push({ x: x - gapMm / 2, y0: y + 1, y1: y + rh + room - 1 });
        if (d.members) {
          for (const mb of d.members) out.push({ ...mb.d, x: x / k + mb.dx, y: (y + R.topRoom) / k + mb.dy, inCluster: true });
          if (!tits[ri]) titles.push({ x, y: y - TITLE + 4.2, txt: d.name });
        } else out.push({ ...d, x: x / k, y: (y + R.topRoom) / k });
        x += d.w * k + gapMm;
      });
      y += rh + room;
    }
    return { boxes: out, k, ox: 0, oy: 0, seps, titles };
  };
  const cell = (L) => Math.min(...L.boxes.map((b) => { const ti = tileInfo(b.s); return L.k * Math.min(ti.tw * b.m.mx, ti.th * b.m.my); }));
  const items = boxes.map(({ x, y, ...d }) => d), MIN = 3.2;
  if (F.perSheet === 'one') return items.map((d) => layout([d]));
  const all = layout(items);
  if (F.perSheet === 'all' || items.length === 1 || cell(all) >= MIN) return [all];
  if (byGroup) {                                              // whole groups per sheet first
    const gs = []; for (const d of items) { const g = d.s.group || ''; const last = gs[gs.length - 1]; if (last && last.g === g) last.items.push(d); else gs.push({ g, items: [d] }); }
    for (let c = 2; c <= gs.length; c++) {
      const per = Math.ceil(items.length / c), chunks = []; let cur = [];
      for (const G of gs) { if (cur.length && cur.length + G.items.length > per) { chunks.push(cur); cur = []; } cur.push(...G.items); }
      if (cur.length) chunks.push(cur);
      const L = chunks.map(layout);
      if (L.every((l) => cell(l) >= MIN)) return L;
    }
  }
  for (let c = 2; c <= items.length; c++) {
    const per = Math.ceil(items.length / c), chunks = [];
    for (let i = 0; i < items.length; i += per) chunks.push(items.slice(i, i + per));
    const L = chunks.map(layout);
    if (L.every((l) => cell(l) >= MIN) || per === 1) return L;
  }
  return [all];
}
/** Font size (mm) and text of a name that has to fit in w mm. */
const fitName = (name, w, max = 3.4) => {
  const n = String(name || ''), fs = Math.max(1.5, Math.min(max, w / Math.max(1, n.length * 0.56)));
  const room = Math.max(3, Math.floor(w / (fs * 0.56)));
  return { fs, txt: n.length > room ? n.slice(0, Math.max(1, room - 1)) + '…' : n };
};
const flown = (p, s, F) => F.truss === 'all' || (F.truss !== 'none' && (!s.stage || !s.stage.placed || (s.stage.y - surfaceMeters(p, s).h / 2) > 0.4));

/**
 * Pages (HTML sections) of the front-view sheets. ctx: { t, LY (layout), page: [w, h] mm of the printable area, date, company, logo }.
 */
export function frontPages(p, O, ctx) {
  const F = { ...frontOptions(O), only: Array.isArray(O.frontOnly) ? O.frontOnly : null }, t = ctx.t, LY = ctx.LY || {};
  p = scopeProject(p, O.scope);
  const boxes = placeScreens(p, F);
  if (!boxes.length) return [];
  const [PW, PH] = ctx.page;
  const TH = themeOf(LY), CART = cartOf(LY, t), FONT = FONT_STACKS[TH.font] || FONT_STACKS.sans, TS = Math.max(0.7, Math.min(1.5, +TH.scale || 1));
  const VALS = tagValues(p, O, { t, appVersion: ctx.appVersion, company: ctx.company, companyContact: LY.contact });
  const valsFor = (sheet) => ({ ...VALS, planche: sheet });
  const bandH = 7.5, cartH = F.cartouche && !LY.cartAll ? Math.max(12, Math.min(60, +CART.h || 25)) : 0, gap = 3;
  const legH = F.labels === 'tags' ? 11 : 0;                 // v1.50.207: strip for the legend tags under the drawing
  const area = { x: 0, y: bandH + gap, w: PW, h: PH - bandH - cartH - 2 * gap - legH };
  // drawing scale: room above each screen for its name, the truss and the port names; below for the size text
  // v1.50.260: room on the sides for the longest port / circuit name (« R·P10 » was cut at the page edge)
  let maxLab = 3;
  for (const b of boxes) { try { for (const lb of portLabels(p, b.s)) maxLab = Math.max(maxLab, String(lb.main || '').length, String(lb.backup || '').length); } catch (_) { /* no cabling */ } }
  if (p.power && (p.power.multi && p.power.multi !== 'direct')) maxLab = Math.max(maxLab, 9);
  const topRoom = F.truss === 'none' && F.namePos === 'bottom' ? 9 : 17, botRoom = F.namePos === 'bottom' && F.labels === 'tags' ? 12 : 9;
  const sideRoom = Math.max(7, Math.min(32, maxLab * 3.6 * 0.62 + (F.labels === 'tags' ? 3.6 * 1.3 + 3 : 2.5)));
  const sets = frontSets(boxes, F, area, { topRoom, botRoom, sideRoom });
  const pr = p.processor || {}, red = pr.redundancy || 'none', pw = p.power || {}, V = Math.max(1, +pw.voltage || 230);
  const fmt = (v, d = 0) => Number(v || 0).toLocaleString(t('pdf.locale') === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
  const out = { data: [], power: [], summary: [] };
  sets.forEach((S0, si) => { for (const [kk, html] of build(S0, sets.length > 1 ? ` ${si + 1}/${sets.length}` : '')) out[kk].push(html); });
  return [...out.data, ...out.power, ...out.summary];

  function build(S0, suffix) {
  const { boxes, k, ox, oy, seps, titles = [] } = S0;
  const ACC = /^#[0-9a-f]{6}$/i.test(F.accent || '') ? F.accent : '#e0201b';
  const X = (m) => ox + m * k, Y = (m) => oy + m * k;

  // ---- one screen: outline, cabinet grid, frames, truss, name
  const screenBase = (b, light, kind = '') => {
    const s = b.s, ti = tileInfo(s), m = b.m, x0 = X(b.x), y0 = Y(b.y), w = b.w * k, h = b.h * k, f = frameOf(s);
    const cw = ti.tw * m.mx * k, ch = ti.th * m.my * k;
    const GR = (kind === 'power' ? F.gridPower : kind === 'data' ? F.gridData : '') || F.grid;
    const fillC = F.fill ? (kind === 'power' ? F.fillPower : F.fillData) || '#fff' : '#fff';
    let g = `<rect x="${r2(x0)}" y="${r2(y0)}" width="${r2(w)}" height="${r2(h)}" fill="${fillC}" stroke="${GR}" stroke-width="0.35"/>`;
    const thin = Math.max(0.08, Math.min(0.22, cw * 0.025)), op = light ? 0.35 : 0.8;
    let d = '';
    for (let c = 1; c < ti.cols; c++) { const x = r2(x0 + c * cw); if (x < x0 + w - 0.05) d += `M${x} ${r2(y0)}V${r2(y0 + h)}`; }
    for (let r = 1; r < ti.rows; r++) { const y = r2(y0 + r * ch); if (y < y0 + h - 0.05) d += `M${r2(x0)} ${y}H${r2(x0 + w)}`; }
    g += `<path d="${d}" stroke="${GR}" stroke-width="${r2(thin)}" opacity="${op}" fill="none"/>`;
    if (f) {
      let e = '';
      for (let c = f.c; c < ti.cols; c += f.c) e += `M${r2(x0 + c * cw)} ${r2(y0)}V${r2(y0 + h)}`;
      for (let r = f.r; r < ti.rows; r += f.r) e += `M${r2(x0)} ${r2(y0 + r * ch)}H${r2(x0 + w)}`;
      g += `<path d="${e}" stroke="${GR}" stroke-width="${r2(thin * 3)}" opacity="${op}" fill="none"/>`;
    }
    // truss + hoist points
    let top = y0;
    if (!b.inCluster && flown(p, s, F)) {
      const ty = y0 - 7.6, th = 2.6, n = Math.max(2, Math.round(b.w / Math.max(0.3, +F.hoistM || 1.2)) + 1);
      let lat = '';
      const step = th * 0.9;
      for (let x = x0; x < x0 + w - 0.1; x += step) lat += `M${r2(x)} ${r2(ty)}L${r2(Math.min(x0 + w, x + step))} ${r2(ty + th)}M${r2(x)} ${r2(ty + th)}L${r2(Math.min(x0 + w, x + step))} ${r2(ty)}`;
      g += `<g stroke="#c9a0a8" fill="none" stroke-width="0.22"><rect x="${r2(x0 - 1)}" y="${r2(ty)}" width="${r2(w + 2)}" height="${th}"/><path d="${lat}"/></g>`;
      let hp = '';
      for (let i = 0; i < n; i++) { const x = x0 + (n === 1 ? w / 2 : i * w / (n - 1)); hp += `<circle cx="${r2(x)}" cy="${r2(ty + th + 0.55)}" r="0.55" fill="#fff" stroke="#333" stroke-width="0.25"/>`; }
      g += hp + `<rect x="${r2(x0)}" y="${r2(y0 - 0.5)}" width="${r2(w)}" height="0.5" fill="#222"/>`;
      top = ty;
    }
    const nm = fitName(s.name, b.inCluster ? w - 1 : w + 5, b.inCluster ? 2.6 : 3.4);
    if (b.inCluster) g += `<text x="${r2(x0 + w / 2)}" y="${r2(y0 + Math.min(h / 2, nm.fs + 1.2))}" text-anchor="middle" font-size="${r2(nm.fs)}" font-weight="700" fill="${F.namePos === 'bottom' ? ACC : '#222'}" stroke="#fff" stroke-width="${r2(nm.fs * 0.28)}" paint-order="stroke">${esc(nm.txt)}</text>`;
    else if (F.namePos === 'bottom') g += `<text x="${r2(x0 + w / 2)}" y="${r2(y0 + h + nm.fs + 1.2 + (F.labels === 'tags' ? 4.6 : 0))}" text-anchor="middle" font-size="${r2(nm.fs)}" font-weight="700" fill="${ACC}">${esc(nm.txt)}</text>`;
    else g += `<text x="${r2(x0 + w / 2)}" y="${r2(top - 2.4)}" text-anchor="middle" font-size="${r2(nm.fs)}" font-weight="700" fill="#222">${esc(nm.txt)}</text>`;
    return { g, x0, y0, w, h, cw, ch, ti };
  };
  const arrow = (x1, y1, x2, y2, col, wd, head = true) => {
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.01) return `<circle cx="${r2(x1)}" cy="${r2(y1)}" r="${r2(wd)}" fill="${col}"/>`;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, hl = Math.min(L * 0.45, wd * 3.4), hw = wd * 2.1;
    const bx = x2 - ux * hl, by = y2 - uy * hl;
    return `<path d="M${r2(x1)} ${r2(y1)}L${r2(head ? bx : x2)} ${r2(head ? by : y2)}" stroke="${col}" stroke-width="${r2(wd)}" stroke-linecap="butt" fill="none"/>`
      + (head ? `<path d="M${r2(x2)} ${r2(y2)}L${r2(bx - uy * hw)} ${r2(by + ux * hw)}L${r2(bx + uy * hw)} ${r2(by - ux * hw)}Z" fill="${col}"/>` : '');
  };
  // v1.50.207: tag (flag) with a rounded left end and a slanted right end
  const tagSize = (txt, size) => { const th = size * 1.45; return { th, tw: Math.max(th * 1.6, String(txt).length * size * 0.62 + size * 1.3) }; };
  const tagShape = (tx, ty, txt, col, size) => {
    const { th, tw } = tagSize(txt, size), sl = th * 0.45, rr = th / 2;
    return `<path d="M${r2(tx + rr)} ${r2(ty)}H${r2(tx + tw)}L${r2(tx + tw - sl)} ${r2(ty + th)}H${r2(tx + rr)}A${r2(rr)} ${r2(rr)} 0 0 1 ${r2(tx + rr)} ${r2(ty)}Z" fill="${col}"/>`
      + `<text x="${r2(tx + (tw - sl * 0.5) / 2 + rr * 0.15)}" y="${r2(ty + th * 0.7)}" text-anchor="middle" font-size="${r2(size * 0.9)}" font-weight="700" fill="#fff">${esc(txt)}</text>`;
  };
  // where to write the name of a cable end: outside the screen, on the nearest edge
  const endLabel = (B, u, txt, col, size, edge = null) => {
    const cx = B.x0 + u.c * B.cw, cy = B.y0 + u.r * B.ch, ti = B.ti;
    let dTop = u.r, dBot = ti.rows - u.r, dL = u.c, dR = ti.cols - u.c;
    if (edge) { dTop = edge === 'T' ? -1 : 1e9; dBot = edge === 'B' ? -1 : 1e9; dL = edge === 'L' ? -1 : 1e9; dR = edge === 'R' ? -1 : 1e9; }   // v1.50.206: the side the cable comes from
    const mn = Math.min(dTop, dBot, dL, dR);
    if (F.labels === 'tags') {                                // v1.50.207: tag (flag) in the colour of the port, white text
      const { th, tw } = tagSize(txt, size);
      let tx, ty;
      if (mn === dTop) { tx = cx - tw / 2; ty = B.y0 - th - 0.7; }
      else if (mn === dBot) { tx = cx - tw / 2; ty = B.y0 + B.h + 0.7; }
      else if (mn === dL) { tx = B.x0 - tw - 0.7; ty = cy - th / 2; }
      else { tx = B.x0 + B.w + 0.7; ty = cy - th / 2; }
      return tagShape(tx, ty, txt, col, size);
    }
    if (mn === dTop) return `<text x="${r2(cx)}" y="${r2(B.y0 - 1.2)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${col}">${esc(txt)}</text>`;
    if (mn === dBot) return `<text x="${r2(cx)}" y="${r2(B.y0 + B.h + size + 0.6)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${col}">${esc(txt)}</text>`;
    if (mn === dL) return `<text x="${r2(B.x0 - 1)}" y="${r2(cy + size * 0.35)}" text-anchor="end" font-size="${size}" font-weight="700" fill="${col}">${esc(txt)}</text>`;
    return `<text x="${r2(B.x0 + B.w + 1)}" y="${r2(cy + size * 0.35)}" font-size="${size}" font-weight="700" fill="${col}">${esc(txt)}</text>`;
  };
  // cable start on an edge: the line goes on to the edge (it comes from outside)
  const toEdge = (B, u, edge = null) => { const ti = B.ti, cx = B.x0 + u.c * B.cw, cy = B.y0 + u.r * B.ch, d = [u.r, ti.rows - u.r, u.c, ti.cols - u.c];
    if (edge) return edge === 'T' ? [cx, B.y0] : edge === 'B' ? [cx, B.y0 + B.h] : edge === 'L' ? [B.x0, cy] : [B.x0 + B.w, cy];
    const mn = Math.min(...d);
    return mn === d[0] ? [cx, B.y0] : mn === d[1] ? [cx, B.y0 + B.h] : mn === d[2] ? [B.x0, cy] : [B.x0 + B.w, cy]; };
  // side a straight run enters (start) or leaves (end) the screen: opposite to / along its direction
  const runEdge = (ua, ub, atStart) => { const dx = ub.c - ua.c, dy = ub.r - ua.r; if (Math.abs(dx) < 1e-6 && Math.abs(dy) < 1e-6) return null;
    const e = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? ['L', 'R'] : ['R', 'L']) : (dy > 0 ? ['T', 'B'] : ['B', 'T']); return atStart ? e[0] : e[1]; };

  // v1.50.260: is a unit (cabinet or frame) on a given edge of the screen / on any edge
  const onEdge = (B, u, e) => { const ti = B.ti, cs = u.tiles.map((q) => q.c), rs = u.tiles.map((q) => q.r);
    return e === 'L' ? Math.min(...cs) === 0 : e === 'R' ? Math.max(...cs) === ti.cols - 1 : e === 'T' ? Math.min(...rs) === 0 : Math.max(...rs) === ti.rows - 1; };
  const touchesEdge = (B, u) => ['L', 'R', 'T', 'B'].some((e) => onEdge(B, u, e));
  // label of a cable starting inside the screen: on its first cabinet, white halo
  const innerLabel = (B, u, txt, col, size, wd, below = false) => {
    const cx = B.x0 + u.c * B.cw, cy = B.y0 + u.r * B.ch;
    if (F.labels === 'tags') { const { th, tw } = tagSize(txt, size); return tagShape(cx - tw / 2, below ? cy + wd * 2.2 : cy - th - wd, txt, col, size); }
    return `<text x="${r2(cx)}" y="${r2(below ? cy + wd * 2.4 + size * 0.8 : cy - wd * 1.3)}" text-anchor="middle" font-size="${size}" font-weight="700" fill="${col}" stroke="#fff" stroke-width="${r2(size * 0.28)}" paint-order="stroke">${esc(txt)}</text>`;
  };
  const drawChains = (B, chains) => {
    // chains: [{ tiles, colorOf(runIndex, nRuns), startLabel, endLabel, startCol, endCol }]
    let g = '';
    const wd = Math.max(0.35, Math.min(1.9, Math.min(B.cw, B.ch) * 0.16)) * Math.max(0.3, Math.min(3, +F.line || 1)), fs = Math.max(2, Math.min(3.6, B.cw * 0.42));
    for (const C of chains) {
      if (!C.tiles.length) continue;
      if (F.mono) C.colorOf = () => '#1a1a1a';
      const { units, runs } = chainRuns(C.s, C.tiles);
      { const L0 = runs.find((r) => !r.turn), L1 = runs.slice().reverse().find((r) => !r.turn);
        C.sEdge = L0 && L0.a === 0 ? runEdge(units[L0.a], units[L0.b], true) : null;
        C.eEdge = L1 && L1.b === units.length - 1 ? runEdge(units[L1.a], units[L1.b], false) : null;
        // v1.50.260: a cable starts / ends on an edge only if its first / last cabinet is on that edge (a circuit starting
        // in the middle of a row was drawn from the screen edge, on top of the previous one, with the same label place)
        if (C.sEdge && !onEdge(B, units[0], C.sEdge)) C.sEdge = null;
        if (C.eEdge && !onEdge(B, units[units.length - 1], C.eEdge)) C.eEdge = null; }
      const inner0 = !C.sEdge, innerE = !C.eEdge;   // starts / ends inside the screen: no line to the edge, label on the cabinet
      const P = (u) => [B.x0 + u.c * B.cw, B.y0 + u.r * B.ch];
      if (F.style === 'detail') {
        const pts = C.tiles.map((t2) => [B.x0 + (t2.c + 0.5) * B.cw, B.y0 + (t2.r + 0.5) * B.ch]);
        if (C.sEdge && C.startLabel) pts.unshift(toEdge(B, units[0], C.sEdge));               // v1.50.207: from the edge the cable comes from
        if (C.eEdge && C.endLabel && units.length > 1) pts.push(toEdge(B, units[units.length - 1], C.eEdge));
        g += `<polyline points="${pts.map((q) => r2(q[0]) + ',' + r2(q[1])).join(' ')}" fill="none" stroke="${C.colorOf(0, 1)}" stroke-width="${r2(wd * 0.45)}" stroke-linejoin="round"/>`;
        const a = pts[pts.length - 2] || pts[0], b2 = pts[pts.length - 1];
        g += arrow(a[0], a[1], b2[0], b2[1], C.colorOf(0, 1), wd * 0.45);
        if (!(C.sEdge && C.startLabel)) g += `<circle cx="${r2(pts[0][0])}" cy="${r2(pts[0][1])}" r="${r2(wd * 0.7)}" fill="${C.colorOf(0, 1)}"/>`;
      } else {
        const long = runs.filter((r) => !r.turn);
        runs.forEach((r, i) => {
          const li = long.indexOf(r), col = r.turn ? C.colorOf(Math.max(0, long.indexOf(runs[i - 1])), long.length) : C.colorOf(li, long.length);
          let [x1, y1] = P(units[r.a]); const [x2, y2] = P(units[r.b]);
          if (i === 0 && !inner0) [x1, y1] = toEdge(B, units[r.a], C.sEdge);
          g += r.turn ? `<path d="M${r2(x1)} ${r2(y1)}L${r2(x2)} ${r2(y2)}" stroke="${col}" stroke-width="${r2(wd * 0.4)}" fill="none" stroke-dasharray="${r2(wd)} ${r2(wd * 0.6)}"/>` : arrow(x1, y1, x2, y2, col, wd, true);
        });
      }
      if (F.style !== 'detail' && inner0) { const [sx, sy] = P(units[0]); g += `<circle cx="${r2(sx)}" cy="${r2(sy)}" r="${r2(wd * 0.75)}" fill="${C.colorOf(0, 1)}"/>`; }
      if (C.startLabel) g += inner0 ? innerLabel(B, units[0], C.startLabel, C.startCol, fs, wd) : endLabel(B, units[0], C.startLabel, C.startCol, fs, C.sEdge);
      if (C.endLabel && units.length > 1) g += innerE ? innerLabel(B, units[units.length - 1], C.endLabel, C.endCol, fs, wd, true) : endLabel(B, units[units.length - 1], C.endLabel, C.endCol, fs, C.eEdge);
    }
    return g;
  };

  const page = (title, body, legend = '') => {
    const W = PW, H = PH;
    const V2 = valsFor(title), BD = { ...FRONT_DEFAULTS.band, ...(F.band || {}) };
    let sv = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" font-family='${FONT}'>`;
    // band (v1.50.204: texts with tags)
    const bt = (k) => esc(tagSegments(BD[k], V2));
    if (F.header === 'pill') {                                 // v1.50.207: label top left, sheet title + logo top right
      const pt = tagSegments(F.pillText || t('fv.frontView'), V2), pfs = 4 * TS, pw = Math.max(20, pt.length * pfs * 0.62 + 8);
      sv += `<rect x="6" y="0.6" width="${r2(pw)}" height="${r2(bandH - 1.2)}" rx="1.6" fill="#111"/><text x="${r2(6 + pw / 2)}" y="${r2(bandH * 0.68)}" text-anchor="middle" font-size="${r2(pfs)}" fill="${ACC}">${esc(pt)}</text>`
        + `<text x="${r2(W - (ctx.logo ? 16 : 3))}" y="${r2(bandH * 0.7)}" text-anchor="end" font-size="${r2(4 * TS)}" font-weight="700" fill="${ACC}">${bt('c')}</text>`
        + (ctx.logo ? `<image href="${ctx.logo}" x="${r2(W - 13)}" y="0.4" width="12" height="${r2(bandH - 0.8)}" preserveAspectRatio="xMidYMid meet"/>` : '');
    } else sv += `<rect x="0" y="0" width="${W}" height="${bandH}" fill="${TH.band}"/><text x="${W * 0.3}" y="${bandH * 0.68}" text-anchor="middle" font-size="${r2(3.6 * TS)}" fill="${TH.bandText}">${bt('l')}</text>`
      + `<text x="${W / 2}" y="${bandH * 0.72}" text-anchor="middle" font-size="${r2(5 * TS)}" font-weight="700" fill="${TH.bandText}">${bt('c')}</text>`
      + `<text x="${W * 0.74}" y="${bandH * 0.68}" text-anchor="middle" font-size="${r2(3.6 * TS)}" fill="${TH.bandText}">${bt('r')}</text>`
      + `<text x="${W - 3}" y="${bandH * 0.68}" text-anchor="end" font-size="${r2(3.6 * TS)}" fill="${TH.bandText}">${bt('e')}</text>`;
    // separators between screens laid side by side
    if (F.seps !== false) for (const sp of seps) sv += `<path d="M${r2(sp.x)} ${r2(sp.y0)}V${r2(sp.y1)}" stroke="#7aa0d8" stroke-width="0.25"/>`;
    for (const tl of titles) sv += `<text x="${r2(tl.x)}" y="${r2(tl.y)}" font-size="${r2(3 * TS)}" font-weight="700" fill="${ACC}">${esc(tl.txt)}</text>`;
    sv += body + legend;
    if (cartH) sv += cartouche(W, H - cartH, cartH, V2);
    return `<section class="pg fv">${sv}</svg></section>`;
  };

  const cartouche = (W, y, h, V2) => cartG(p, O, ctx, { W, y, h, vals: V2, CART, TH, TS, LY });

  const pages = [];
  // ---- DATA
  if (F.pages.data) {
    let body = '';
    for (const b of boxes) {
      const B = screenBase(b, false, 'data'); body += B.g;
      const dc = dataChain(b.s, pr), labs = portLabels(p, b.s);
      const chains = dc.ports.map((tiles, i) => {
        const lb = labs[i] || {}, roles = F.colors !== 'ports';
        const pc = F.portColors[i % F.portColors.length];
        return { s: b.s, tiles, startLabel: lb.cont ? '' : lb.main || '', endLabel: lb.backup || '', startCol: roles ? F.colMain : pc, endCol: roles ? F.colBackup : pc,
          colorOf: (ri, n) => (roles ? (lb.backup && n > 1 && ri === n - 1 ? F.colBackup : F.colMain) : pc) };
      });
      body += drawChains(B, chains);
    }
    const leg = `<g font-size="2.5"><rect x="2" y="${r2(area.y + area.h - 4.5)}" width="5" height="1.6" fill="${F.colMain}"/><text x="8.5" y="${r2(area.y + area.h - 3.2)}" fill="#333">${esc(t('fv.main'))}</text>`
      + (red !== 'none' && F.colors !== 'ports' ? `<rect x="26" y="${r2(area.y + area.h - 4.5)}" width="5" height="1.6" fill="${F.colBackup}"/><text x="32.5" y="${r2(area.y + area.h - 3.2)}" fill="#333">${esc(t('fv.backup'))}</text>` : '') + '</g>';
    const legT = F.labels === 'tags' ? tagShape(4, area.y + area.h + 1.5, t('fv.main'), F.colMain, 3) + (red !== 'none' ? tagShape(4, area.y + area.h + 6.3, t('fv.backup'), F.colBackup, 3) : '') : leg;
    pages.push(['data', page('DATA' + suffix, body, F.colors === 'ports' ? '' : legT)]);
  }
  // ---- POWER
  if (F.pages.power) {
    let body = ''; const dist = hasDistros(pw), seen = new Map();
    for (const b of boxes) {
      const B = screenBase(b, false, 'power'); body += B.g;
      const ch = powerChain(b.s, pw, p.cabling), nums = circuitNumbers(p, b.s);
      const chains = ch.circuits.map((tiles, i) => {
        const nb = nums[i] || { n: i + 1 }, wy = dist ? circuitWay(pw, nb.n, p) : null;
        const ci = wy ? wy.di : 0, col = F.powerColors[ci % F.powerColors.length];
        if (wy) seen.set(ci, wy.name || ('Distri ' + (ci + 1)));
        return { s: b.s, tiles, startLabel: nb.cont ? '' : (wy ? String(wy.k || wy.way) : (() => { const mt = circuitMultiTag(p, nb.n); return mt ? `${nb.n} · ${mt}` : String(nb.n); })()), startCol: col, endLabel: '', colorOf: () => col };
      });
      body += drawChains(B, chains);
    }
    let leg = '';
    if (seen.size) { let lx = 2; for (const [ci, name] of [...seen.entries()].sort((a, b) => a[0] - b[0])) { const col = F.powerColors[ci % F.powerColors.length]; leg += `<rect x="${lx}" y="${r2(area.y + area.h + (legH ? 3 : -4.5))}" width="5" height="1.6" fill="${col}"/><text x="${lx + 6.5}" y="${r2(area.y + area.h + (legH ? 4.3 : -3.2))}" font-size="2.5" fill="#333">${esc(name)}</text>`; lx += 10 + name.length * 1.5; } }
    pages.push(['power', page('POWER' + suffix, body, leg)]);
  }
  // ---- SUMMARY
  if (F.pages.summary) {
    let body = '';
    for (const b of boxes) {
      const B = screenBase(b, true); body += B.g;
      const s = b.s, ti = B.ti, st = surfaceStats(p, s), dc = dataChain(s, pr), crc = powerChain(s, pw, p.cabling);
      const tilePx = Math.round(ti.tw) * Math.round(ti.th), tw = +(pw.basis === 'avg' ? (s.power.wattsAvg || s.power.wattsMax) : s.power.wattsMax) || 0;
      const portsN = dc.ports.length, maxT = Math.max(0, ...dc.ports.map((x) => x.length)), circN = crc.circuits.length, maxC = Math.max(0, ...crc.circuits.map((x) => x.length));
      const W = (st.tiles || 0) * tw, f = frameOf(s);
      const lines = [
        [`${fmt(s.w)} × ${fmt(s.h)} px = ${fmt(s.w * s.h)} px`, 1],
        [t('fv.sPorts', { n: portsN, t: maxT, px: fmt(maxT * tilePx) }), 1],
        (s.data && s.data.flow) === 'cols' ? [t('fv.sCol', { px: fmt(ti.rows * tilePx), w: tw ? fmt(ti.rows * tw) : '—' }), 1] : (s.data && s.data.flow || 'rows') === 'rows' ? [t('fv.sRow', { px: fmt(ti.cols * tilePx), w: tw ? fmt(ti.cols * tw) : '—' }), 1] : null,
        [t('fv.sCirc', { n: circN, a: pw.amps || 16, w: tw ? fmt(maxC * tw) : '—' }), 1],
        tw ? [t('fv.sTotW', { w: fmt(W), a: fmt(W / V, 1) }), 1] : null,
        st.kg ? [t('fv.sKg', { kg: fmt(st.kg) }), 1] : null,
        [procModelLabel(pr), 0.85]
      ].filter(Boolean);
      const fs = Math.max(2, Math.min(4, B.w / 22, B.h / (lines.length * 1.9)));
      const ty = B.y0 + B.h / 2 - (lines.length - 1) * fs * 0.75;
      body += `<g text-anchor="middle" fill="#111" font-weight="700">${lines.map(([l, sc], i) => `<text x="${r2(B.x0 + B.w / 2)}" y="${r2(ty + i * fs * 1.5)}" font-size="${r2(fs * sc)}"${sc < 1 ? ' fill="#1f5fbf" font-weight="400"' : ''}>${esc(l)}</text>`).join('')}</g>`;
      const big = Math.max(3, Math.min(6, B.w / 9));
      body += `<text x="${r2(B.x0 + B.w / 2)}" y="${r2(B.y0 + B.h + big + 1.5 + (F.namePos === 'bottom' ? 5 : 0))}" text-anchor="middle" font-size="${r2(big)}" font-weight="700" fill="#111">${esc(t('fv.sSize', { c: ti.cols, r: ti.rows }))}${f ? ' ' + esc(t('fv.sFrames', { c: f.c, r: f.r })) : ''}</text>`;
    }
    pages.push(['summary', page(t('fv.summary') + suffix, body)]);
  }
  return pages;
  }
}
