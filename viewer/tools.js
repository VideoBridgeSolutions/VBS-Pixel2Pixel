// Pixel2Pixel Viewer / mobile app — quick tools (v0.9.21): LED calculator and quick pixel map.
// Same engine as the desktop app: a one-screen project is built with model.js (cabling, power, processors)
// and drawn with render.js, so the figures and the test pattern match Pixel2Pixel exactly.
import * as M from './js/model.js';
import * as P from './js/panels.js';
import { Renderer } from './js/render.js';
import { renderView, safeName } from './js/export.js';
import { PROJECTOR_LIBRARY } from './js/projectors.js';
import { saveMyPanel, deleteMyPanel, sync as dbSync } from './dbsync.js';

const TXT = {
  fr: { calc: 'Calculateur', pix: 'Pixelmap rapide', model: 'Modèle de dalle', brand: 'Marque', noModel: 'Sans modèle (saisie libre)', cabW: 'Dalle L (mm)', cabH: 'Dalle H (mm)', pxW: 'Dalle L (px)', pxH: 'Dalle H (px)',
    unitM: 'Mètres', unitT: 'Dalles', unitP: 'Pixels', width: 'Largeur', height: 'Hauteur', screen: 'Écran', tiles: 'dalles', weight: 'Poids', pmax: 'Puissance max / moy.', circ: 'Circuits', ports: 'Ports data', proc: 'Processeur', vision: 'Distance de vision', size: 'Taille',
    power: 'Alimentation', volt: 'Tension (V)', amps: 'Circuit (A)', phases: 'Phases', processor: 'Processeur', rounded: 'Arrondi à des dalles entières : {w} × {h} m.', exact: 'Tombe juste en dalles entières.', toPix: 'Créer le pixelmap', unknown: 'non renseigné',
    pattern: 'Motif', colors: 'Couleurs', name: "Nom de l'écran", png: 'Exporter le PNG', p2p: "Ouvrir sur l'ordi (.p2pmap)", grid: 'Grille', circle: 'Cercle', diag: 'Diagonales', nums: 'Numéros', label: 'Nom et taille', ptn: { checker: 'Damier', gradient: 'Dégradé', bars: 'Barres', solid: 'Uni' },
    myName: 'Nom du modèle (ex. Location X 3.9)', mySave: 'Enregistrer cette dalle dans « Mes modèles »', mySaveBtn: 'Enregistrer', myDelete: 'Supprimer ce modèle', dbCount: '{n} modèles dans la base', dbRefresh: 'Mettre à jour la base', dbDone: 'Base à jour', dbFail: 'Base injoignable (hors ligne ?)',
    toolsH: 'Outils', calcH: 'LED, optique vidéoprojecteur, règle de trois', modeLed: 'Écran LED', modePj: 'Vidéoprojecteur', modeX: 'Règle de trois',
    pjModel: 'Vidéoprojecteur', pjFree: 'Saisie libre', lens: 'Optique', trMin: 'Ratio min', trMax: 'Ratio max', lumens: 'Lumens', stack: 'Empilés', gain: 'Gain écran', aspect: 'Format (L : H)', solve: 'Je connais', byDist: 'la distance', byWidth: "la taille de l'écran", dist: 'Distance (m)', imgW: "Largeur d'image (m)", scrW: "Largeur de l'écran (m)", scrH: "Hauteur de l'écran (m)", scrHint: "Hauteur vide : au format du projecteur.", scr: 'Écran', fitW: 'bandes à gauche et à droite', fitH: 'bandes en haut et en bas', fit: "Image sur l'écran", fitIn: 'Dans l\'écran', fitFW: 'Pleine largeur', fitFH: 'Pleine hauteur', spillV: 'déborde en haut et en bas', spillH: 'déborde à gauche et à droite', each: 'de chaque côté', usedPx: 'Pixels sur l\'écran', fitHint: "Pleine largeur / hauteur : l'image remplit l'écran et déborde ; masquer le débord dans le contenu (ou cadre / jupe noire).", imgWr: "Largeur d'image", imgH: 'Hauteur', distR: 'Distance de projection', lux: 'Éclairement', nits: 'Luminance', outZoom: 'Hors de la plage du zoom', inZoom: 'Dans la plage du zoom', tr: 'Ratio', img: 'Image', zoom: 'Zoom (grand angle → télé)', xA: 'Si', xB: 'donne', xC: 'alors', xRes: 'donne', xHint: 'Produit en croix : résultat = B × C ÷ A. Ex. : 1920 px → 3840 px, alors 1080 px → 2160 px.', swap: 'Inverser', pixH: "Mire d'un écran, export PNG", procs: 'proc.', mono: 'mono', tri: 'tri' },
  en: { calc: 'Calculator', pix: 'Quick pixel map', model: 'Cabinet model', brand: 'Brand', noModel: 'No model (type the values)', cabW: 'Cabinet W (mm)', cabH: 'Cabinet H (mm)', pxW: 'Cabinet W (px)', pxH: 'Cabinet H (px)',
    unitM: 'Metres', unitT: 'Cabinets', unitP: 'Pixels', width: 'Width', height: 'Height', screen: 'Screen', tiles: 'cabinets', weight: 'Weight', pmax: 'Power max / avg', circ: 'Circuits', ports: 'Data ports', proc: 'Processor', vision: 'Viewing distance', size: 'Size',
    power: 'Power', volt: 'Voltage (V)', amps: 'Circuit (A)', phases: 'Phases', processor: 'Processor', rounded: 'Rounded to whole cabinets: {w} × {h} m.', exact: 'Fits whole cabinets.', toPix: 'Make the pixel map', unknown: 'not set',
    pattern: 'Pattern', colors: 'Colours', name: 'Screen name', png: 'Export PNG', p2p: 'Open on the computer (.p2pmap)', grid: 'Grid', circle: 'Circle', diag: 'Diagonals', nums: 'Numbers', label: 'Name and size', ptn: { checker: 'Checker', gradient: 'Gradient', bars: 'Bars', solid: 'Solid' },
    myName: 'Model name (e.g. Rental X 3.9)', mySave: 'Save this cabinet in “My models”', mySaveBtn: 'Save', myDelete: 'Delete this model', dbCount: '{n} models in the database', dbRefresh: 'Update the database', dbDone: 'Database up to date', dbFail: 'Database unreachable (offline?)',
    toolsH: 'Tools', calcH: 'LED, projector throw, rule of three', modeLed: 'LED screen', modePj: 'Projector', modeX: 'Rule of three',
    pjModel: 'Projector', pjFree: 'Type the values', lens: 'Lens', trMin: 'Ratio min', trMax: 'Ratio max', lumens: 'Lumens', stack: 'Stacked', gain: 'Screen gain', aspect: 'Aspect (W : H)', solve: 'I know', byDist: 'the distance', byWidth: 'the screen size', dist: 'Distance (m)', imgW: 'Image width (m)', scrW: 'Screen width (m)', scrH: 'Screen height (m)', scrHint: 'Empty height: projector aspect.', scr: 'Screen', fitW: 'bars left and right', fitH: 'bars top and bottom', fit: 'Image on the screen', fitIn: 'Inside the screen', fitFW: 'Full width', fitFH: 'Full height', spillV: 'spills above and below', spillH: 'spills left and right', each: 'each side', usedPx: 'Pixels on the screen', fitHint: 'Full width / height: the image fills the screen and spills over; mask the spill in the content (or a black frame / skirt).', imgWr: 'Image width', imgH: 'Height', distR: 'Throw distance', lux: 'Illuminance', nits: 'Luminance', outZoom: 'Outside the zoom range', inZoom: 'Within the zoom range', tr: 'Ratio', img: 'Image', zoom: 'Zoom (wide → tele)', xA: 'If', xB: 'gives', xC: 'then', xRes: 'gives', xHint: 'Cross-multiplication: result = B × C ÷ A. E.g. 1920 px → 3840 px, then 1080 px → 2160 px.', swap: 'Swap', pixH: 'Test pattern of a screen, PNG export', procs: 'proc.', mono: 'single', tri: 'three' }
};

// state kept between the two tools (and while switching tabs)
const T = (() => { let s = null; try { s = JSON.parse(localStorage.getItem('p2pv.tools') || 'null'); } catch (_) { /* private */ } return Object.assign({ zoom: 0, fw: 1920, fh: 1080, fcustom: false, scr: null, footer: true, mode: 'led', pj: '', lens: '', trMin: 1.5, trMax: 2, lumens: 20000, stack: 1, gain: 1, arW: 16, arH: 10, solve: 'd', dist: 15, imgW: 8, xa: 1920, xb: 3840, xc: 1080, panel: '', cabW: 500, cabH: 500, pxW: 192, pxH: 192, kg: 0, wMax: 0, wAvg: 0, unit: 'm', w: 6, h: 3, volt: 230, amps: 16, phases: 1, proc: 'NovaStar', name: 'ECRAN', preset: 'Red', pattern: 'checker', circle: true, diag: true, grid: true, nums: false, label: true }, s || {}); })();
const save = () => { try { localStorage.setItem('p2pv.tools', JSON.stringify(T)); } catch (_) { /* private */ } };
const num = (v, d = 2) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR');

/** Cabinet of one screen of the pixel map: its own library model (sc.panel), else the calculator's cabinet. */
function cabOf(sc) {
  const pn = sc && sc.panel ? P.panelById(sc.panel) : null;
  if (!pn) return cab();
  return { pn, cabW: +pn.cabW || 500, cabH: +pn.cabH || 500, pxW: +pn.pxW || 128, pxH: +pn.pxH || 128, kg: +pn.kg || 0, wMax: +pn.wMax || 0, wAvg: +pn.wAvg || 0, pitch: +pn.pitch || 0 };
}
function cab() {
  const pn = T.panel ? P.panelById(T.panel) : null;
  return pn ? { pn, cabW: +pn.cabW || 500, cabH: +pn.cabH || 500, pxW: +pn.pxW || 128, pxH: +pn.pxH || 128, kg: +pn.kg || 0, wMax: +pn.wMax || 0, wAvg: +pn.wAvg || 0, pitch: +pn.pitch || 0 }
    : { pn: null, cabW: +T.cabW || 500, cabH: +T.cabH || 500, pxW: +T.pxW || 128, pxH: +T.pxH || 128, kg: +T.kg || 0, wMax: +T.wMax || 0, wAvg: +T.wAvg || 0, pitch: (+T.cabW || 500) / (+T.pxW || 128) };
}
/** Cabinets across / down from the typed size (metres, cabinets or pixels), always whole cabinets (rounded up). */
function grid(c) {
  const w = Math.max(0, +T.w || 0), h = Math.max(0, +T.h || 0);
  if (T.unit === 't') return { cols: Math.max(1, Math.round(w)), rows: Math.max(1, Math.round(h)) };
  if (T.unit === 'p') return { cols: Math.max(1, Math.ceil(w / c.pxW - 1e-6)), rows: Math.max(1, Math.ceil(h / c.pxH - 1e-6)) };
  return { cols: Math.max(1, Math.ceil((w * 1000) / c.cabW - 1e-6)), rows: Math.max(1, Math.ceil((h * 1000) / c.cabH - 1e-6)) };
}
/** One-screen project, built and cabled by the desktop engine. */
export function toolProject() {
  const c = cab(), g = grid(c);
  const p = M.newProject();
  p.name = T.name || 'ECRAN';
  p.processor = { ...p.processor, type: T.proc in M.PROCESSORS ? T.proc : 'NovaStar', portsPerProc: (M.PROCESSORS[T.proc] || {}).portsPerProc || 16 };
  p.power = { ...p.power, voltage: +T.volt || 230, amps: +T.amps || 16, phases: +T.phases === 3 ? 3 : 1 };
  const s = p.surfaces[0];
  Object.assign(s, { name: (T.name || 'ECRAN').toUpperCase(), w: g.cols * c.pxW, h: g.rows * c.pxH, pitch: c.pitch || 0 });
  s.tile = { ...s.tile, mode: 'px', tw: c.pxW, th: c.pxH };
  if (c.pn) s.panel = { id: c.pn.id, brand: c.pn.brand, model: c.pn.model, pitch: c.pn.pitch, cabW: c.pn.cabW, cabH: c.pn.cabH, pxW: c.pn.pxW, pxH: c.pn.pxH, kg: c.pn.kg ?? null, wMax: c.pn.wMax ?? null, wAvg: c.pn.wAvg ?? null };
  else s.panel = { id: '', brand: '', model: '', pitch: c.pitch, cabW: c.cabW, cabH: c.cabH, pxW: c.pxW, pxH: c.pxH };
  s.power.wattsMax = c.wMax; s.power.wattsAvg = c.wAvg; s.power.kg = c.kg;
  s.comp = { ...s.comp, x: s.w / 2, y: s.h / 2 };
  p.composition = { ...p.composition, w: s.w, h: s.h };
  p.outputs[0] = { ...p.outputs[0], name: 'OUTPUT1', w: s.w, h: s.h };
  p.slices = [M.newSlice(s, p.outputs[0].id, { x: 0, y: 0 })];
  // test pattern
  s.pattern = T.pattern; s.colors = { ...s.colors, preset: T.preset };
  Object.assign(p.style, { circle: !!T.circle, diagonals: !!T.diag, grid: !!T.grid, numbering: T.nums ? 'colrow' : 'none', showName: !!T.label, showSize: !!T.label, footer: false, info: false, logoSlots: [] });
  return { p, s, c, g };
}

const seg = (h, items, cur, on) => h('div', { class: 'seg tseg' }, items.map(([v, lb]) => h('button', { class: cur === v ? 'on' : '', type: 'button', onclick: () => on(v) }, lb)));
const field = (h, id, label, value, on, attrs = {}) => h('div', { class: 'tf' }, h('label', { for: id }, label), h('input', { id, value: String(value), inputmode: 'decimal', autocomplete: 'off', ...attrs, onchange: (e) => on(e.target.value) }));

function modelPicker(h, L, rerender) {
  const cur = T.panel ? P.panelById(T.panel) : null;
  const brandSel = h('select', { id: 'tb', 'aria-label': L.brand }, h('option', { value: '' }, L.noModel), P.brands().map((b) => h('option', { value: b, selected: cur && cur.brand === b ? true : null }, b)));
  const modelSel = h('select', { id: 'tm', 'aria-label': L.model, disabled: cur ? null : true }, cur ? P.modelsOf(cur.brand).map((m) => h('option', { value: m.id, selected: m.id === T.panel ? true : null }, `${m.model} · P${m.pitch}`)) : []);
  brandSel.addEventListener('change', () => { const ms = brandSel.value ? P.modelsOf(brandSel.value) : []; T.panel = ms[0] ? ms[0].id : ''; save(); rerender(); });
  modelSel.addEventListener('change', () => { T.panel = modelSel.value; save(); rerender(); });
  const box = h('div', { class: 'tf' }, h('label', { for: 'tb' }, L.model), h('div', { class: 'trow2' }, brandSel, modelSel));
  if (cur) return [box, dbLine(h, L, rerender, T.panel)];
  return [box, dbLine(h, L, rerender, ''), h('div', { class: 'tgrid' },
    field(h, 'tcw', L.cabW, T.cabW, (v) => { T.cabW = +v || 500; save(); rerender(); }), field(h, 'tch', L.cabH, T.cabH, (v) => { T.cabH = +v || 500; save(); rerender(); }),
    field(h, 'tpw', L.pxW, T.pxW, (v) => { T.pxW = Math.round(+v) || 128; save(); rerender(); }), field(h, 'tph', L.pxH, T.pxH, (v) => { T.pxH = Math.round(+v) || 128; save(); rerender(); }),
    field(h, 'tkg', L.weight + ' (kg)', T.kg, (v) => { T.kg = +v || 0; save(); rerender(); }), field(h, 'twm', 'W max', T.wMax, (v) => { T.wMax = +v || 0; save(); rerender(); })),
    (() => { const nm = h('input', { id: 'tmy', placeholder: L.myName, autocomplete: 'off', class: 'nin name' });
      return h('div', { class: 'tf' }, h('label', { for: 'tmy' }, L.mySave), h('div', { class: 'trow2' }, nm, h('button', { class: 'btn', type: 'button', onclick: () => {
        const name = String(nm.value || '').trim(); if (!name) { nm.focus(); return; }
        const id = 'my-' + P.slug(name);
        saveMyPanel({ id, brand: P.CUSTOM_BRAND, model: name, pitch: Math.round((+T.cabW || 500) / (+T.pxW || 128) * 1000) / 1000, cabW: +T.cabW || 500, cabH: +T.cabH || 500, pxW: +T.pxW || 128, pxH: +T.pxH || 128, kg: +T.kg || 0, wMax: +T.wMax || 0, wAvg: Math.round((+T.wMax || 0) / 3) });
        T.panel = id; save(); rerender(); } }, L.mySaveBtn))); })()];
}
/** Footer of the model pickers: database state, refresh, delete an own model. */
function dbLine(h, L, rerender, curId) {
  const cur = curId ? P.panelById(curId) : null;
  const n = P.library().length;
  return h('div', { class: 'dbline' }, h('span', {}, L.dbCount.replace('{n}', n)),
    h('button', { type: 'button', class: 'linkbtn', onclick: async (e) => { e.target.textContent = '…'; const r = await dbSync(true); e.target.textContent = r && r.ok ? L.dbDone : L.dbFail; setTimeout(rerender, 900); } }, L.dbRefresh),
    cur && cur.custom ? h('button', { type: 'button', class: 'linkbtn', onclick: () => { deleteMyPanel(cur.id); if (T.panel === cur.id) T.panel = ''; save(); rerender(); } }, L.myDelete) : null);
}

/** Calculator. ctx: { h, lang, go(tool) } */
export function renderCalc(main, ctx) {
  const { h } = ctx, L = TXT[ctx.lang] || TXT.fr;
  main.className = 'tools';
  const rerender = () => { main.innerHTML = ''; renderCalc(main, ctx); };
  main.append(h('div', { class: 'tmode' }, seg(h, [['led', L.modeLed], ['pj', L.modePj], ['x', L.modeX]], T.mode, (v) => { T.mode = v; save(); rerender(); })));
  if (T.mode === 'pj') return renderPj(main, ctx, L, rerender);
  if (T.mode === 'x') return renderCross(main, ctx, L, rerender);
  const { p, s, c, g } = toolProject();
  const sum = M.cablingSummary(p), st = sum.per[s.id] || M.surfaceStats(p, s), m = M.surfaceMeters(p, s), vd = M.viewingDistance(c.pitch);
  const wantM = T.unit === 'm' ? [+T.w, +T.h] : null;
  const exact = !wantM || (Math.abs(m.w - wantM[0]) < 0.005 && Math.abs(m.h - wantM[1]) < 0.005);
  const kv = (k, v) => h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v));
  const unitLab = T.unit === 'm' ? ' (m)' : T.unit === 't' ? '' : ' (px)';
  const inputs = h('section', { class: 'tpane in', 'aria-label': L.calc },
    h('h1', {}, L.calc), ...modelPicker(h, L, rerender),
    seg(h, [['m', L.unitM], ['t', L.unitT], ['p', L.unitP]], T.unit, (u) => {
      const cc = cab(), gg = grid(cc);   // convert what is typed so the screen stays the same
      if (u === 't') { T.w = gg.cols; T.h = gg.rows; } else if (u === 'p') { T.w = gg.cols * cc.pxW; T.h = gg.rows * cc.pxH; } else { T.w = Math.round(gg.cols * cc.cabW) / 1000; T.h = Math.round(gg.rows * cc.cabH) / 1000; }
      T.unit = u; save(); rerender();
    }),
    h('div', { class: 'tgrid' }, field(h, 'tw', L.width + unitLab, T.w, (v) => { T.w = +String(v).replace(',', '.') || 0; save(); rerender(); }), field(h, 'th', L.height + unitLab, T.h, (v) => { T.h = +String(v).replace(',', '.') || 0; save(); rerender(); })),
    );
  const inputsB = h('section', { class: 'tpane inb', 'aria-label': L.power },
    h('h2', {}, L.power),
    h('div', { class: 'tgrid' }, field(h, 'tv', L.volt, T.volt, (v) => { T.volt = +v || 230; save(); rerender(); }), field(h, 'ta', L.amps, T.amps, (v) => { T.amps = +v || 16; save(); rerender(); })),
    seg(h, [[1, L.mono], [3, L.tri]], +T.phases === 3 ? 3 : 1, (v) => { T.phases = v; save(); rerender(); }),
    h('h2', {}, L.processor),
    (() => { const sel = h('select', { 'aria-label': L.processor }, Object.entries(M.PROCESSORS).filter(([, v]) => v && v.label).map(([k, v]) => h('option', { value: k, selected: k === T.proc ? true : null }, v.label))); sel.addEventListener('change', () => { T.proc = sel.value; save(); rerender(); }); return sel; })());
  const res = h('section', { class: 'tpane out', 'aria-label': L.screen },
    h('div', { class: 'tbig' }, h('span', {}, `${L.screen} · ${g.cols} × ${g.rows} = ${g.cols * g.rows} ${L.tiles}`), h('b', {}, `${s.w} × ${s.h} px`)),
    h('div', { class: 'tcard' },
      kv(L.size, `${num(m.w)} × ${num(m.h)} m`),
      kv(L.weight, c.kg ? `${num(st.kg, 1)} kg` : '—'),
      kv(L.pmax, c.wMax ? `${num(st.wattsMax / 1000)} / ${num(st.wattsAvg / 1000)} kW` : '—'),
      kv(L.circ, c.wMax ? `${st.circuits} × ${T.amps} A` : '—'),
      kv(L.ports, `${sum.mainPorts}`),
      kv(L.proc, `${sum.procs} ${L.procs}`),
      kv(L.vision, vd ? `${num(vd.min, 1)} – ${num(vd.opt, 1)} m` : '—')),
    h('div', { class: 'tnote' + (exact ? '' : ' warn') }, exact ? L.exact : L.rounded.replace('{w}', num(m.w)).replace('{h}', num(m.h))),
    h('button', { class: 'btn primary tgo', type: 'button', onclick: () => { calcToPix(); ctx.go('pix'); } }, L.toPix));
  main.append(h('div', { class: 'tcols areas' }, inputs, res, inputsB));
}

// ---------------------------------------------------------------- projector throw
const fnum = (v) => +String(v).replace(',', '.') || 0;
function renderPj(main, ctx, L, rerender) {
  const { h } = ctx;
  const md = T.pj ? PROJECTOR_LIBRARY.find((m) => m.id === T.pj) : null;
  const ln = md ? (md.lenses || []).find((l) => l.id === T.lens) || (md.lenses || [])[0] : null;
  const trMin = ln ? ln.trMin : fnum(T.trMin) || 1, trMax = ln ? Math.max(ln.trMin, ln.trMax) : Math.max(fnum(T.trMax) || trMin, trMin);
  const lumens = (md ? md.lumens : fnum(T.lumens)) * Math.max(1, Math.round(+T.stack || 1));
  const arW = md ? md.resW : fnum(T.arW) || 16, arH = md ? md.resH : fnum(T.arH) || 9;
  const brands = [...new Set(PROJECTOR_LIBRARY.map((m) => m.brand))].sort();
  const brandSel = h('select', { id: 'pb', 'aria-label': L.pjModel }, h('option', { value: '' }, L.pjFree), brands.map((b) => h('option', { value: b, selected: md && md.brand === b ? true : null }, b)));
  brandSel.addEventListener('change', () => { const m0 = PROJECTOR_LIBRARY.find((m) => m.brand === brandSel.value); T.pj = m0 ? m0.id : ''; T.lens = ''; save(); rerender(); });
  const modelSel = h('select', { 'aria-label': L.pjModel, disabled: md ? null : true }, md ? PROJECTOR_LIBRARY.filter((m) => m.brand === md.brand).map((m) => h('option', { value: m.id, selected: m.id === T.pj ? true : null }, `${m.model} · ${Math.round(m.lumens).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} lm`)) : []);
  modelSel.addEventListener('change', () => { T.pj = modelSel.value; T.lens = ''; save(); rerender(); });
  const lensSel = md ? h('select', { id: 'pl', 'aria-label': L.lens }, (md.lenses || []).map((l) => h('option', { value: l.id, selected: ln && l.id === ln.id ? true : null }, `${l.name} · ${l.trMin === l.trMax ? l.trMin : l.trMin + '–' + l.trMax}`))) : null;
  if (lensSel) lensSel.addEventListener('change', () => { T.lens = lensSel.value; save(); rerender(); });
  const inputs = h('section', { class: 'tpane in', 'aria-label': L.modePj }, h('h1', {}, L.modePj),
    h('div', { class: 'tf' }, h('label', { for: 'pb' }, L.pjModel), h('div', { class: 'trow2' }, brandSel, modelSel)),
    md ? h('div', { class: 'tf' }, h('label', { for: 'pl' }, L.lens), lensSel) : h('div', { class: 'tgrid' },
      field(h, 'pt1', L.trMin, T.trMin, (v) => { T.trMin = fnum(v); save(); rerender(); }), field(h, 'pt2', L.trMax, T.trMax, (v) => { T.trMax = fnum(v); save(); rerender(); }),
      field(h, 'plm', L.lumens, T.lumens, (v) => { T.lumens = fnum(v); save(); rerender(); }), field(h, 'par', L.aspect, `${T.arW}:${T.arH}`, (v) => { const m = String(v).split(/[:x×/]/).map(fnum); if (m[0] > 0 && m[1] > 0) { T.arW = m[0]; T.arH = m[1]; } save(); rerender(); }, { inputmode: 'text' })),
    h('div', { class: 'tgrid' }, field(h, 'pst', L.stack, T.stack, (v) => { T.stack = Math.max(1, Math.round(fnum(v))); save(); rerender(); }), field(h, 'pga', L.gain, T.gain, (v) => { T.gain = fnum(v) || 1; save(); rerender(); })),
    h('h2', {}, L.solve), seg(h, [['d', L.byDist], ['w', L.byWidth]], T.solve, (v) => { T.solve = v; save(); rerender(); }),
    T.solve === 'd' ? field(h, 'pd', L.dist, T.dist, (v) => { T.dist = fnum(v); save(); rerender(); })
      : h('div', {}, h('div', { class: 'tgrid' }, field(h, 'pw', L.scrW, T.imgW, (v) => { T.imgW = fnum(v); save(); rerender(); }), field(h, 'ph', L.scrH, T.imgH || '', (v) => { T.imgH = fnum(v) || 0; save(); rerender(); })),
        h('p', { class: 'thint' }, L.scrHint),
        (() => { const sW = fnum(T.imgW) || 0, sH = fnum(T.imgH) || 0; if (!(sW && sH) || Math.abs(sW / sH - arW / arH) < 0.005) return null;
          return h('div', { class: 'tf' }, h('span', {}, L.fit), seg(h, [['in', L.fitIn], ['w', L.fitFW], ['h', L.fitFH]], T.fit || 'in', (v) => { T.fit = v; save(); rerender(); }), T.fit === 'w' || T.fit === 'h' ? h('p', { class: 'thint' }, L.fitHint) : null); })()));
  // v0.9.27: screen size (width + optional height); a screen of another aspect gets the image fitted inside (contain)
  const scrSize = () => {
    const sW = fnum(T.imgW) || 0, sH = fnum(T.imgH) || 0, r = arW / arH;
    if (sW && sH) {
      if (Math.abs(sW / sH - r) < 0.005) return { sW, sH, W: sW, fit: '' };
      const m = T.fit || 'in', W = m === 'w' ? sW : m === 'h' ? sH * r : Math.min(sW, sH * r), H = W / r;
      return { sW, sH, W, fit: W < sW - 1e-6 ? 'w' : H < sH - 1e-6 ? 'h' : '', spill: W > sW + 1e-6 ? 'h' : H > sH + 1e-6 ? 'v' : '', sp: Math.max(W - sW, H - sH) / 2 };
    }
    if (sH && !sW) return { sW: sH * r, sH, W: sH * r, fit: '' };
    const W = sW || 1; return { sW: W, sH: W / r, W, fit: '' };
  };
  const kv = (k, v) => h('div', { class: 'kv' }, h('span', {}, k), h('b', {}, v));
  let big, rows = [];
  const area = (w) => w * w * arH / arW;
  if (T.solve === 'd') {
    const D = fnum(T.dist), wMax = D / trMin, wMin = D / trMax;
    big = trMin === trMax ? `${num(wMin)} m` : `${num(wMin)} – ${num(wMax)} m`;
    rows = [kv(L.imgH, trMin === trMax ? `${num(wMin * arH / arW)} m` : `${num(wMin * arH / arW)} – ${num(wMax * arH / arW)} m`),
      kv(L.lux, lumens ? `${Math.round(lumens / area(wMax)).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} – ${Math.round(lumens / area(wMin)).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} lx` : '—'),
      kv(L.nits, lumens ? `${Math.round(lumens * (+T.gain || 1) / Math.PI / area(wMax)).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} – ${Math.round(lumens * (+T.gain || 1) / Math.PI / area(wMin)).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} cd/m²` : '—')];
  } else {
    const S = scrSize(), W = S.W, dMin = W * trMin, dMax = W * trMax;
    big = trMin === trMax ? `${num(dMin)} m` : `${num(dMin)} – ${num(dMax)} m`;
    const Hh = W * arH / arW, note = S.spill ? ` · ${S.spill === 'v' ? L.spillV : L.spillH} (${num(S.sp)} m ${L.each})` : S.fit ? ' · ' + (S.fit === 'w' ? L.fitW : L.fitH) : '';
    rows = [kv(L.scr, `${num(S.sW)} × ${num(S.sH)} m`), kv(L.img, `${num(W)} × ${num(Hh)} m${note}`),
      ...(md && (S.spill || S.fit) ? [kv(L.usedPx, `${Math.round(arW * Math.min(1, S.sW / W))} × ${Math.round(arH * Math.min(1, S.sH / Hh))} px`)] : []), kv(L.lux, lumens && W ? `${Math.round(lumens / area(W)).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} lx` : '—'), kv(L.nits, lumens && W ? `${Math.round(lumens * (+T.gain || 1) / Math.PI / area(W)).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR')} cd/m²` : '—')];
  }
  // v0.9.24: 3D view — projector, cone and screen at the chosen zoom (slider when the lens zooms)
  const zoomAt = (z) => trMin + (trMax - trMin) * Math.min(1, Math.max(0, z));
  const sceneVals = () => {
    const tr = zoomAt(+T.zoom || 0);
    if (T.solve === 'd') { const D = fnum(T.dist) || 1, W = D / tr; return { tr, D, W, H: W * arH / arW }; }
    const S = scrSize(); return { tr, D: S.W * tr, W: S.W, H: S.W * arH / arW, sW: S.sW, sH: S.sH };
  };
  const cap = h('figcaption', {});
  const fig = h('figure', { class: 'tfig pj3' }, h('div', { class: 'pj3host' }), cap);
  const setCap = () => { const v = sceneVals(); cap.textContent = `${L.tr} ${num(v.tr)} · ${L.distR} ${num(v.D)} m · ${L.img} ${num(v.W)} × ${num(v.H)} m`; };
  const zoomBox = trMax > trMin ? h('div', { class: 'tf' }, h('label', { for: 'pz' }, L.zoom),
    h('input', { id: 'pz', type: 'range', min: '0', max: '1', step: '0.01', value: String(+T.zoom || 0), class: 'zoomr', oninput: (e) => { T.zoom = +e.target.value; save(); setCap(); pj3Update(sceneVals()); } })) : null;
  setCap();
  setTimeout(() => pj3Mount(fig.querySelector('.pj3host'), sceneVals(), L), 0);
  const res = h('section', { class: 'tpane out' },
    fig, zoomBox,
    h('div', { class: 'tbig' }, h('span', {}, T.solve === 'd' ? L.imgWr : L.distR), h('b', {}, big)),
    h('div', { class: 'tcard' }, kv(L.tr, trMin === trMax ? String(trMin) : `${trMin} – ${trMax}`), kv(L.lumens, lumens ? Math.round(lumens).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'fr-FR') + ' lm' : '—'), kv(L.aspect, `${arW} : ${arH}`), ...rows));
  main.append(h('div', { class: 'tcols' }, inputs, res));
}


// ---------------------------------------------------------------- projector 3D view (three.js, loaded on demand; one WebGL context kept)
const P3 = { THREE: null, OC: null, r: null, scene: null, cam: null, ctl: null, grp: null, host: null, raf: 0, ro: null };
async function pj3Mount(host, v, L) {
  if (!host || !host.isConnected) return;
  try {
    if (!P3.THREE) { P3.THREE = await import('./vendor/three/three.module.js'); P3.OC = (await import('./vendor/three/addons/OrbitControls.js')).OrbitControls; }
    const THREE = P3.THREE;
    if (!P3.r) {
      P3.r = new THREE.WebGLRenderer({ antialias: true, alpha: false }); P3.r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); P3.r.setClearColor(0x16191d);
      P3.scene = new THREE.Scene(); P3.cam = new THREE.PerspectiveCamera(45, 1, 0.05, 2000);
      P3.scene.add(new THREE.HemisphereLight(0xffffff, 0x334455, 1.4)); const dl = new THREE.DirectionalLight(0xffffff, 1.2); dl.position.set(5, 10, 7); P3.scene.add(dl);
      P3.ctl = new P3.OC(P3.cam, P3.r.domElement); P3.ctl.enableDamping = true;
      P3.r.domElement.style.touchAction = 'none'; P3.r.domElement.className = 'pj3cv';
      const loop = () => { P3.raf = requestAnimationFrame(loop); if (!P3.host || !P3.host.isConnected) return; P3.ctl.update(); P3.r.render(P3.scene, P3.cam); };
      loop();
    }
    P3.host = host; host.append(P3.r.domElement);
    const fit = () => { const w = host.clientWidth || 320, hh = Math.round(Math.min(420, Math.max(220, w * 0.62))); P3.r.setSize(w, hh, false); P3.r.domElement.style.width = '100%'; P3.r.domElement.style.height = hh + 'px'; P3.cam.aspect = w / hh; P3.cam.updateProjectionMatrix(); };
    if (P3.ro) P3.ro.disconnect(); P3.ro = new ResizeObserver(fit); P3.ro.observe(host); fit();
    P3.L = L; pj3Update(v, true, L);
  } catch (e) { host.textContent = '3D : ' + (e.message || e); }
}
/** Rebuild the projector, the cone and the screen (metres). Screen centre at the lens height, on the lens axis (no shift). */
function pj3Update(v, frame = false, L = null) {
  if (!P3.r || !P3.THREE) return;
  const THREE = P3.THREE;
  if (P3.grp) { P3.scene.remove(P3.grp); P3.grp.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
  const g = new THREE.Group(); P3.grp = g; P3.scene.add(g);
  const D = Math.max(0.2, v.D), W = Math.max(0.1, v.W), H = Math.max(0.1, v.H);
  const SW = v.sW || W, SH = v.sH || H, boxed = SW - W > 1e-3 || SH - H > 1e-3, spill = W - SW > 1e-3 || H - SH > 1e-3;
  const IW = Math.min(W, SW), IH = Math.min(H, SH);                 // lit part of the screen
  const cy = 0;                                                // no floor: lens axis at the origin height
  // screen
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(SW, SH), new THREE.MeshBasicMaterial({ color: boxed ? 0x5a606b : 0xd8dde8, side: THREE.DoubleSide }));
  const zb = Math.max(0.01, D * 0.002);
  scr.position.set(0, cy, boxed ? -zb : 0); g.add(scr);
  if (boxed) { const im = new THREE.Mesh(new THREE.PlaneGeometry(IW, IH), new THREE.MeshBasicMaterial({ color: 0xd8dde8, side: THREE.DoubleSide })); im.position.set(0, cy, 0.002); g.add(im); }
  if (spill) {   // image spilling outside the screen: translucent orange band + dashed outline of the whole image
    const sp = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0xf2994a, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
    sp.position.set(0, cy, -zb * 2); g.add(sp);
    const ol = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(W, H)), new THREE.LineDashedMaterial({ color: 0xf2994a, dashSize: W / 40, gapSize: W / 70 }));
    ol.computeLineDistances(); ol.position.set(0, cy, 0.003); g.add(ol);
  }
  const frameGeo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(SW, SH)); const fr = new THREE.LineSegments(frameGeo, new THREE.LineBasicMaterial({ color: 0x4f8bff })); fr.position.copy(scr.position); fr.position.z += 0.005; g.add(fr);
  // projector body (lens at z = D, body behind it)
  const k = Math.max(1, D / 12);                                // drawn a bit bigger from far away, so it stays visible
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55 * k, 0.28 * k, 0.65 * k), new THREE.MeshStandardMaterial({ color: 0x3a3f47, roughness: 0.5 }));
  body.position.set(0, cy, D + 0.34 * k); g.add(body);
  const be = new THREE.LineSegments(new THREE.EdgesGeometry(body.geometry), new THREE.LineBasicMaterial({ color: 0x6e9fff })); be.position.copy(body.position); g.add(be);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.06, 20), new THREE.MeshStandardMaterial({ color: 0x4f8bff, emissive: 0x1d3a7a }));
  lens.rotation.x = Math.PI / 2; lens.position.set(0, cy, D + 0.01); g.add(lens);
  // cone
  const L0 = new THREE.Vector3(0, cy, D), C = [[-W / 2, cy - H / 2], [W / 2, cy - H / 2], [W / 2, cy + H / 2], [-W / 2, cy + H / 2]].map(([x, y]) => new THREE.Vector3(x, y, 0.004));
  const pos = []; for (let i = 0; i < 4; i++) { const a = C[i], b = C[(i + 1) % 4]; pos.push(L0.x, L0.y, L0.z, a.x, a.y, a.z, b.x, b.y, b.z); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.add(new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: 0x4f8bff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false })));
  const lp = []; for (const c of C) lp.push(L0.x, L0.y, L0.z, c.x, c.y, c.z);
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3));
  g.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0x6e9fff })));
  // throw distance along the lens axis
  const dm = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, cy, 0.01), new THREE.Vector3(0, cy, D)]), new THREE.LineDashedMaterial({ color: 0xf2c94c, dashSize: 0.25 * Math.max(1, D / 12), gapSize: 0.15 * Math.max(1, D / 12) }));
  dm.computeLineDistances(); g.add(dm);
  // dimensions (cotes): image width above, image height at the left side, throw distance on the axis
  const u = Math.max(D, SW, SH, W, H), off = u * 0.05, tk = u * 0.018, fx = (n) => n.toFixed(2).replace('.', ',') + ' m';
  const cm = new THREE.LineBasicMaterial({ color: 0xf2c94c, depthTest: false });
  const seg = (pts) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p))), cm.clone()); l.renderOrder = 5; g.add(l); };
  const label = (txt, p) => {
    const cv = document.createElement('canvas'), fs = 56, c2 = cv.getContext('2d'); c2.font = `600 ${fs}px Geist, system-ui, sans-serif`;
    const tw = Math.ceil(c2.measureText(txt).width) + 36; cv.width = tw; cv.height = fs + 28;
    c2.fillStyle = 'rgba(18,20,24,0.88)'; c2.beginPath(); c2.roundRect ? c2.roundRect(0, 0, tw, cv.height, 16) : c2.rect(0, 0, tw, cv.height); c2.fill();
    c2.strokeStyle = '#F2C94C'; c2.lineWidth = 3; c2.stroke();
    c2.font = `600 ${fs}px Geist, system-ui, sans-serif`; c2.fillStyle = '#F2C94C'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(txt, tw / 2, cv.height / 2 + 2);
    const tex = new THREE.CanvasTexture(cv); if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    const hh = u * 0.085; sp.scale.set(hh * tw / cv.height, hh, 1); sp.position.set(...p); sp.renderOrder = 6; g.add(sp);
  };
  { const W = SW, H = SH;   // cotes = screen size
  const yt = cy + Math.max(H, v.H) / 2 + off, xl = -Math.max(W, v.W) / 2 - off, z0 = 0.01;   // outside a spilling image
  seg([[-W / 2, yt, z0], [W / 2, yt, z0], [-W / 2, yt - tk, z0], [-W / 2, yt + tk, z0], [W / 2, yt - tk, z0], [W / 2, yt + tk, z0], [-W / 2, cy + H / 2, z0], [-W / 2, yt + tk, z0], [W / 2, cy + H / 2, z0], [W / 2, yt + tk, z0]]);
  label(`${(L || P3.L) === TXT.en ? 'W' : 'L'} ${fx(W)}`, [0, yt + off * 1.4, z0]);
  seg([[xl, cy - H / 2, z0], [xl, cy + H / 2, z0], [xl - tk, cy - H / 2, z0], [xl + tk, cy - H / 2, z0], [xl - tk, cy + H / 2, z0], [xl + tk, cy + H / 2, z0], [-W / 2, cy - H / 2, z0], [xl - tk, cy - H / 2, z0], [-W / 2, cy + H / 2, z0], [xl - tk, cy + H / 2, z0]]);
  label(`H ${fx(H)}`, [xl - off * 2.6, cy, z0]); }
  const yd = cy - Math.max(SH, H) / 2 - off;
  seg([[0, yd, 0], [0, yd, D], [-tk, yd, 0], [tk, yd, 0], [-tk, yd, D], [tk, yd, D], [0, cy - SH / 2, 0], [0, yd - tk, 0], [0, cy, D], [0, yd - tk, D]]);
  label(`D ${fx(D)}`, [0, yd - off * 1.4, D / 2]);
  if (frame) {
    const r = Math.max(D, SW, SH, W, H) * 1.15;
    P3.ctl.target.set(0, cy, D * 0.45);
    P3.cam.position.set(r * 0.75, cy + r * 0.55, D * 0.45 + r * 0.95);
    P3.cam.far = Math.max(200, r * 20); P3.cam.updateProjectionMatrix(); P3.ctl.update();
  }
}
// ---------------------------------------------------------------- rule of three (cross-multiplication)
function renderCross(main, ctx, L, rerender) {
  const { h } = ctx;
  const a = fnum(T.xa), b = fnum(T.xb), c = fnum(T.xc), x = a ? (b * c) / a : NaN;
  const out = Number.isFinite(x) ? (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : num(x, 4)) : '—';
  const f = (id, lab, key) => h('div', { class: 'tf' }, h('label', { for: id }, lab), h('input', { id, value: String(T[key]), inputmode: 'decimal', autocomplete: 'off', oninput: (e) => { T[key] = e.target.value; save(); const A = fnum(T.xa), B = fnum(T.xb), C = fnum(T.xc), X = A ? (B * C) / A : NaN; const el = main.querySelector('.xres b'); if (el) el.textContent = Number.isFinite(X) ? (Math.abs(X - Math.round(X)) < 1e-9 ? String(Math.round(X)) : num(X, 4)) : '—'; } }));
  const pane = h('section', { class: 'tpane in xpane', 'aria-label': L.modeX }, h('h1', {}, L.modeX),
    h('div', { class: 'xgrid' }, f('xa', L.xA + ' (A)', 'xa'), h('span', { class: 'xarrow', 'aria-hidden': 'true' }, '→'), f('xb', L.xB + ' (B)', 'xb'),
      f('xc', L.xC + ' (C)', 'xc'), h('span', { class: 'xarrow', 'aria-hidden': 'true' }, '→'), h('div', { class: 'tf xres' }, h('span', {}, L.xRes), h('b', {}, out))),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => { const t0 = T.xa; T.xa = T.xb; T.xb = t0; save(); rerender(); } }, L.swap),
    h('p', { class: 'tnote' }, L.xHint));
  main.append(h('div', { class: 'tcols one' }, pane));
}

const R = new Renderer(() => {});
const FORMATS = [[1920, 1080], [3840, 2160], [2560, 1440], [4096, 2160], [1920, 1200], [3840, 1080]];
/** Screens of the quick pixel map: [{ name, cols, rows, x, y }] in the output (px), same cabinet for all. */
function pixScreens() {
  if (!Array.isArray(T.scr)) { const c = cab(), g = grid(c); T.scr = [{ name: (T.name || 'ECRAN').toUpperCase(), cols: g.cols, rows: g.rows, x: 0, y: 0 }]; }
  return T.scr;
}
/** Output project of the quick pixel map: one output at the chosen format, every screen as a slice at its position. */
export function pixProject() {
  const c = cab(), list = pixScreens();
  const p = M.newProject();
  p.name = list[0] ? list[0].name : 'PIXELMAP';
  const W = Math.max(64, Math.round(+T.fw || 1920)), H = Math.max(64, Math.round(+T.fh || 1080));
  p.outputs[0] = { ...p.outputs[0], name: 'OUTPUT1', w: W, h: H };
  p.surfaces = []; p.slices = [];
  list.forEach((sc, i) => {
    const c = cabOf(sc);
    const s = M.newSurface({ name: String(sc.name || 'ECRAN ' + (i + 1)).toUpperCase(), w: Math.max(1, sc.cols) * c.pxW, h: Math.max(1, sc.rows) * c.pxH, pitch: c.pitch || 0 });
    s.tile = { ...s.tile, mode: 'px', tw: c.pxW, th: c.pxH };
    s.panel = c.pn ? { id: c.pn.id, brand: c.pn.brand, model: c.pn.model, pitch: c.pn.pitch, cabW: c.pn.cabW, cabH: c.pn.cabH, pxW: c.pn.pxW, pxH: c.pn.pxH } : { id: '', brand: '', model: '', pitch: c.pitch, cabW: c.cabW, cabH: c.cabH, pxW: c.pxW, pxH: c.pxH };
    s.pattern = T.pattern; s.colors = { ...s.colors, preset: T.preset, hue: list.length > 1 ? Math.round((i * 360) / list.length) % 360 : 0 };
    s.comp = { ...s.comp, x: (+sc.x || 0) + s.w / 2, y: (+sc.y || 0) + s.h / 2 };
    p.surfaces.push(s);
    p.slices.push(M.newSlice(s, p.outputs[0].id, { x: Math.round(+sc.x || 0), y: Math.round(+sc.y || 0) }));
  });
  p.composition = { ...p.composition, w: W, h: H };
  Object.assign(p.style, { circle: !!T.circle, diagonals: !!T.diag, grid: !!T.grid, numbering: T.nums ? 'colrow' : 'none', showName: !!T.label, showSize: !!T.label, footer: !!T.footer, info: false, logoSlots: [] });
  return { p, c, W, H, list };
}
/** Model of one screen of the pixel map: brand, then model, from the library (« — » = the calculator's cabinet). */
function scrModel(h, L, sc, rerender) {
  const cur = sc.panel ? P.panelById(sc.panel) : null;
  const b = h('select', { 'aria-label': L.brand }, h('option', { value: '' }, L.sameCalc), P.brands().map((x) => h('option', { value: x, selected: cur && cur.brand === x ? true : null }, x)));
  const m = h('select', { 'aria-label': L.model, disabled: cur ? null : true }, cur ? P.modelsOf(cur.brand).map((x) => h('option', { value: x.id, selected: x.id === sc.panel ? true : null }, `${x.model} · P${x.pitch}`)) : []);
  const keep = () => { const k = cabOf(sc); return { w: sc.cols * k.cabW, h: sc.rows * k.cabH }; };   // same size in metres when the model changes
  const apply = (id) => { const before = keep(); sc.panel = id; const k = cabOf(sc); sc.cols = Math.max(1, Math.round(before.w / k.cabW)); sc.rows = Math.max(1, Math.round(before.h / k.cabH)); save(); rerender(); };
  b.addEventListener('change', () => { const ms = b.value ? P.modelsOf(b.value) : []; apply(ms[0] ? ms[0].id : ''); });
  m.addEventListener('change', () => apply(m.value));
  return h('div', { class: 'scr-m' }, b, m);
}
/** Problems of the layout: screens outside the output, overlapping screens. */
function pixIssues(c, W, H, list) {
  const r = list.map((sc) => { const k = cabOf(sc); return { n: sc.name, x: +sc.x || 0, y: +sc.y || 0, w: sc.cols * k.pxW, h: sc.rows * k.pxH }; });
  const out = r.filter((a) => a.x < 0 || a.y < 0 || a.x + a.w > W || a.y + a.h > H).map((a) => a.n);
  const ov = [];
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const a = r[i], b = r[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) ov.push(a.n + ' / ' + b.n); }
  return { out, ov };
}
/** Quick pixel map. ctx: { h, lang, go, saveCanvas, download(name, text) } */
export function renderPix(main, ctx) {
  const { h } = ctx, L = { ...TXT.fr, ...PIXT.fr, ...(TXT[ctx.lang] || {}), ...(PIXT[ctx.lang] || {}) };
  main.className = 'tools';
  const rerender = () => { main.innerHTML = ''; renderPix(main, ctx); };
  const { p, c, W, H, list } = pixProject();
  const full = renderView(R, p, p.outputs[0].id);
  const k = Math.min(1, 1600 / Math.max(full.width, full.height));
  const pv = document.createElement('canvas'); pv.width = Math.max(1, Math.round(full.width * k)); pv.height = Math.max(1, Math.round(full.height * k));
  const g2 = pv.getContext('2d'); g2.drawImage(full, 0, 0, pv.width, pv.height); pv.className = 'tprev';
  const snap = g2.getImageData(0, 0, pv.width, pv.height);
  // drag a screen on the preview (touch or mouse): rectangle follows the finger, snapped to 8 px, the edges of the output
  // and of the other screens; the pattern is redrawn on release
  let drag = null;
  const rects = () => list.map((sc) => { const k = cabOf(sc); return { sc, x: +sc.x || 0, y: +sc.y || 0, w: sc.cols * k.pxW, h: sc.rows * k.pxH }; });
  const toPx = (e) => { const b = pv.getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width * W, y: (e.clientY - b.top) / b.height * H }; };
  const snapV = (v, size, edges, tol) => { let best = Math.round(v / 8) * 8, bd = tol; for (const e of edges) for (const cand of [e, e - size]) { const d = Math.abs(v - cand); if (d < bd) { bd = d; best = cand; } } return best; };
  pv.style.touchAction = 'none';
  pv.addEventListener('pointerdown', (e) => {
    const q = toPx(e), hit = rects().reverse().find((r) => q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h);
    if (!hit) return;
    drag = { r: hit, dx: q.x - hit.x, dy: q.y - hit.y, x: hit.x, y: hit.y }; pv.setPointerCapture(e.pointerId);
  });
  pv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const q = toPx(e), others = rects().filter((r) => r.sc !== drag.r.sc), tol = 24 / k;
    drag.x = snapV(q.x - drag.dx, drag.r.w, [0, W, ...others.flatMap((o) => [o.x, o.x + o.w])], tol); if (Math.abs(drag.x + drag.r.w / 2 - W / 2) < tol) drag.x = Math.round(W / 2 - drag.r.w / 2);
    drag.y = snapV(q.y - drag.dy, drag.r.h, [0, H, ...others.flatMap((o) => [o.y, o.y + o.h])], tol); if (Math.abs(drag.y + drag.r.h / 2 - H / 2) < tol) drag.y = Math.round(H / 2 - drag.r.h / 2);
    g2.putImageData(snap, 0, 0);
    g2.fillStyle = 'rgba(79,139,255,0.35)'; g2.strokeStyle = '#ffffff'; g2.lineWidth = 2;
    g2.fillRect(drag.x * k, drag.y * k, drag.r.w * k, drag.r.h * k); g2.strokeRect(drag.x * k, drag.y * k, drag.r.w * k, drag.r.h * k);
    g2.fillStyle = '#ffffff'; g2.font = '600 14px Geist, sans-serif'; g2.fillText(`${drag.r.sc.name}  ${Math.round(drag.x)}, ${Math.round(drag.y)}`, drag.x * k + 6, drag.y * k + 18);
  });
  const end = () => { if (!drag) return; drag.r.sc.x = Math.round(drag.x); drag.r.sc.y = Math.round(drag.y); drag = null; save(); rerender(); };
  pv.addEventListener('pointerup', end); pv.addEventListener('pointercancel', end);

  const chip = (key, lb) => h('button', { type: 'button', class: 'chip' + (T[key] ? ' on' : ''), 'aria-pressed': T[key] ? 'true' : 'false', onclick: () => { T[key] = !T[key]; save(); rerender(); } }, lb);
  const presets = ['Red', 'Blue', 'Green', 'Orange', 'Purple', 'Cyan'].filter((n) => M.COLOR_PRESETS[n]);
  const fmtKey = `${W}x${H}`, known = FORMATS.some(([a, b]) => `${a}x${b}` === fmtKey);
  const fmtSel = h('select', { id: 'pf', 'aria-label': L.format }, FORMATS.map(([a, b]) => h('option', { value: `${a}x${b}`, selected: `${a}x${b}` === fmtKey ? true : null }, `${a} × ${b}`)), h('option', { value: 'custom', selected: known ? null : true }, L.custom));
  fmtSel.addEventListener('change', () => { if (fmtSel.value !== 'custom') { const [a, b] = fmtSel.value.split('x').map(Number); T.fw = a; T.fh = b; } else T.fcustom = true; save(); rerender(); });
  const nIn = (val, on, lab, w = '') => h('input', { value: String(val), inputmode: 'numeric', 'aria-label': lab, class: 'nin ' + w, onchange: (e) => { on(Math.round(+String(e.target.value).replace(',', '.') || 0)); save(); rerender(); } });
  const issues = pixIssues(c, W, H, list);
  const scrRows = list.map((sc, i) => h('div', { class: 'scr' },
    h('input', { value: sc.name, 'aria-label': L.name, class: 'nin name', onchange: (e) => { sc.name = (e.target.value || 'ECRAN').toUpperCase(); save(); rerender(); } }),
    h('div', { class: 'scr-n' }, nIn(sc.cols, (v) => { sc.cols = Math.max(1, v); }, L.cols), h('span', {}, '×'), nIn(sc.rows, (v) => { sc.rows = Math.max(1, v); }, L.rows), h('em', {}, L.tiles)),
    h('div', { class: 'scr-n' }, h('span', {}, 'X'), nIn(sc.x, (v) => { sc.x = v; }, 'X'), h('span', {}, 'Y'), nIn(sc.y, (v) => { sc.y = v; }, 'Y')),
    h('div', { class: 'scr-px' }, `${sc.cols * cabOf(sc).pxW} × ${sc.rows * cabOf(sc).pxH} px`),
    scrModel(h, L, sc, rerender),
    h('button', { type: 'button', class: 'ic sm', 'aria-label': L.remove, onclick: () => { list.splice(i, 1); save(); rerender(); } }, '✕')));
  const side = h('section', { class: 'tpane in', 'aria-label': L.pix },
    h('h1', {}, L.pix),
    savedBar(h, L, rerender),
    h('div', { class: 'tf' }, h('label', { for: 'pf' }, L.format), fmtSel),
    known && !T.fcustom ? null : h('div', { class: 'tgrid' }, field(h, 'pfw', L.width + ' (px)', W, (v) => { T.fw = Math.round(+v) || 1920; save(); rerender(); }), field(h, 'pfh', L.height + ' (px)', H, (v) => { T.fh = Math.round(+v) || 1080; save(); rerender(); })),
    h('h2', {}, L.screensH),
    h('div', { class: 'scrs' }, scrRows.length ? scrRows : h('div', { class: 'tnote' }, L.empty)),
    h('div', { class: 'trow2 eq' },
      h('button', { class: 'btn', type: 'button', onclick: () => { const last = list[list.length - 1] || { cols: 4, rows: 2, x: 0, y: 0 }; const used = rects(); let y = Math.max(0, ...used.map((r) => r.y + r.h)); const ns = { name: `ECRAN ${list.length + 1}`, cols: last.cols, rows: last.rows, panel: last.panel || '', x: 0, y }; if (y + ns.rows * cabOf(ns).pxH > H) { ns.y = 0; ns.x = Math.max(0, ...used.map((r) => r.x + r.w)); } list.push(ns); save(); rerender(); } }, '+ ' + L.add),
      h('button', { class: 'btn', type: 'button', onclick: () => { const sl = list.map((sc) => ({ sc, w: sc.cols * cabOf(sc).pxW, h: sc.rows * cabOf(sc).pxH })).sort((a, b) => b.h - a.h || b.w - a.w); let x = 0, y = 0, rowH = 0; for (const it of sl) { if (x + it.w > W && x > 0) { x = 0; y += rowH; rowH = 0; } it.sc.x = x; it.sc.y = y; x += it.w; rowH = Math.max(rowH, it.h); } save(); rerender(); } }, L.pack)),
    issues.out.length || issues.ov.length ? h('div', { class: 'tnote warn' }, [issues.out.length ? L.outside + ' ' + issues.out.join(', ') : '', issues.ov.length ? L.overlap + ' ' + issues.ov.join(', ') : ''].filter(Boolean).join(' · ')) : null,
    h('h2', {}, L.pattern), seg(h, Object.entries(L.ptn), T.pattern, (v) => { T.pattern = v; save(); rerender(); }),
    h('div', { class: 'chips' }, chip('grid', L.grid), chip('circle', L.circle), chip('diag', L.diag), chip('nums', L.nums), chip('label', L.label), chip('footer', L.footer)),
    h('h2', {}, L.colors),
    h('div', { class: 'swatches' }, presets.map((n) => { const cs = M.COLOR_PRESETS[n]; const a = (cs && (cs.c1 || cs[0])) || '#888', b = (cs && (cs.c2 || cs[1])) || '#444'; return h('button', { type: 'button', class: 'sw2' + (T.preset === n ? ' on' : ''), 'aria-label': n, style: { background: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }, onclick: () => { T.preset = n; save(); rerender(); } }); })),
    h('div', { class: 'tnote' }, L.mixNote));
  const out = h('section', { class: 'tpane out' },
    h('figure', { class: 'tfig' }, pv, h('figcaption', {}, `OUTPUT · ${W} × ${H} px — ${L.dragHint}`)),
    h('button', { class: 'btn primary tgo', type: 'button', onclick: () => ctx.saveCanvas(renderView(R, p, p.outputs[0].id), safeName(`${list.map((x) => x.name).join('+').slice(0, 60)} - ${W}x${H}`) + '.png', { w: W, h: H }) }, L.png),
    h('button', { class: 'btn ghost', type: 'button', onclick: () => ctx.download(safeName(p.name) + '.p2pmap', JSON.stringify(p)) }, L.p2p));
  main.append(h('div', { class: 'tcols prevfirst' }, side, out));
}
// ---------------------------------------------------------------- saved pixel maps (on the device)
const PM_KEY = 'p2pv.pixmaps';
const PM_FIELDS = ['fw', 'fh', 'fcustom', 'scr', 'pattern', 'preset', 'circle', 'diag', 'grid', 'nums', 'label', 'footer'];
export function savedPixmaps() { try { return JSON.parse(localStorage.getItem(PM_KEY) || '[]'); } catch (_) { return []; } }
function writePixmaps(list) { try { localStorage.setItem(PM_KEY, JSON.stringify(list)); return true; } catch (_) { return false; } }
function savedBar(h, L, rerender) {
  const list = savedPixmaps().sort((a, b) => b.at - a.at);
  const cur = list.find((x) => x.id === T.pmId) || null;
  const nameIn = h('input', { value: T.pmName || (cur ? cur.name : ''), placeholder: L.pmName, 'aria-label': L.pmName, class: 'nin name', onchange: (e) => { T.pmName = e.target.value; save(); } });
  const pick = h('select', { 'aria-label': L.pmList }, h('option', { value: '' }, list.length ? L.pmOpen : L.pmNone), list.map((x) => h('option', { value: x.id, selected: x.id === T.pmId ? true : null }, `${x.name} · ${new Date(x.at).toLocaleDateString()}`)));
  pick.addEventListener('change', () => { const x = list.find((y) => y.id === pick.value); if (!x) return; for (const k of PM_FIELDS) if (k in x.data) T[k] = JSON.parse(JSON.stringify(x.data[k])); T.pmId = x.id; T.pmName = x.name; save(); rerender(); });
  const doSave = () => {
    const name = String(nameIn.value || '').trim() || L.pmUntitled;
    const all = savedPixmaps(), id = T.pmId && all.some((x) => x.id === T.pmId) ? T.pmId : 'pm' + Date.now().toString(36);
    const data = {}; for (const k of PM_FIELDS) data[k] = JSON.parse(JSON.stringify(T[k] ?? null));
    const next = all.filter((x) => x.id !== id); next.push({ id, name, at: Date.now(), data });
    T.pmId = id; T.pmName = name; save();
    if (!writePixmaps(next)) { alert(L.pmFull); return; }
    rerender();
  };
  return h('div', { class: 'pmbar' },
    h('div', { class: 'trow2' }, nameIn, h('button', { class: 'btn primary', type: 'button', onclick: doSave }, cur ? L.pmSave : L.pmSaveNew)),
    h('div', { class: 'pmrow' }, pick,
      h('button', { class: 'btn', type: 'button', onclick: () => { T.pmId = ''; T.pmName = ''; T.scr = []; save(); rerender(); } }, L.pmNew),
      cur ? h('button', { class: 'btn', type: 'button', onclick: () => { T.pmId = ''; T.pmName = (T.pmName || cur.name) + ' 2'; save(); rerender(); } }, L.pmDup) : null,
      cur ? h('button', { class: 'ic sm', type: 'button', 'aria-label': L.pmDel, onclick: () => { if (!confirm(L.pmDelQ.replace('{n}', cur.name))) return; writePixmaps(savedPixmaps().filter((x) => x.id !== cur.id)); T.pmId = ''; save(); rerender(); } }, '✕') : null));
}
/** « Make the pixel map » from the calculator: the calculated screen becomes the first screen of the pixel map. */
export function calcToPix() {
  const c = cab(), g = grid(c), list = pixScreens();
  list[0] = { ...list[0], cols: g.cols, rows: g.rows, panel: T.panel || '' };
  const W = g.cols * c.pxW, H = g.rows * c.pxH;
  if (W > (+T.fw || 1920) || H > (+T.fh || 1080)) { const f = FORMATS.find(([a, b]) => a >= W && b >= H); if (f) { T.fw = f[0]; T.fh = f[1]; } else { T.fw = W; T.fh = H; T.fcustom = true; } }
  save();
}
const PIXT = {
  fr: { format: 'Format du pixelmap (output)', custom: 'Personnalisé…', screensH: 'Écrans dans le pixelmap', cols: 'Colonnes', rows: 'Rangées', add: 'Écran', pack: 'Ranger', remove: 'Retirer', outside: 'Hors du format :', overlap: 'Se chevauchent :', footer: 'Pied de page', change: 'Changer', pmName: 'Nom du pixelmap', pmList: 'Pixelmaps enregistrés', pmOpen: 'Ouvrir un pixelmap enregistré…', pmNone: 'Aucun pixelmap enregistré', pmSave: 'Enregistrer', pmSaveNew: 'Enregistrer', pmNew: 'Nouveau', pmDup: 'Dupliquer', pmDel: 'Supprimer ce pixelmap', pmDelQ: 'Supprimer « {n} » de cet appareil ?', pmUntitled: 'Pixelmap', pmFull: "Mémoire de l'appareil pleine : supprime d'anciens pixelmaps.", empty: 'Aucun écran : touche « + Écran ».', sameCalc: 'Dalle du calculateur', mixNote: "Chaque écran a son modèle de dalle (bibliothèque). En changeant de modèle, l'écran garde sa taille en mètres. Glisser un écran sur l'aperçu pour le placer : il s'aimante aux bords et au centre du format et aux autres écrans.", dragHint: "glisser un écran pour le placer" },
  en: { format: 'Pixel map format (output)', custom: 'Custom…', screensH: 'Screens in the pixel map', cols: 'Columns', rows: 'Rows', add: 'Screen', pack: 'Arrange', remove: 'Remove', outside: 'Outside the format:', overlap: 'Overlapping:', footer: 'Footer', change: 'Change', pmName: 'Pixel map name', pmList: 'Saved pixel maps', pmOpen: 'Open a saved pixel map…', pmNone: 'No saved pixel map', pmSave: 'Save', pmSaveNew: 'Save', pmNew: 'New', pmDup: 'Duplicate', pmDel: 'Delete this pixel map', pmDelQ: 'Delete “{n}” from this device?', pmUntitled: 'Pixel map', pmFull: 'Device storage full: delete old pixel maps.', empty: 'No screen: tap “+ Screen”.', sameCalc: "Calculator's cabinet", mixNote: 'Each screen has its own cabinet model (library). When the model changes, the screen keeps its size in metres. Drag a screen on the preview to place it: it snaps to the edges and centre of the format and to the other screens.', dragHint: 'drag a screen to place it' }
};
export function toolsLabels(lang) { const L = TXT[lang] || TXT.fr; return { toolsH: L.toolsH, calc: L.calc, pix: L.pix, calcH: L.calcH, pixH: L.pixH }; }
