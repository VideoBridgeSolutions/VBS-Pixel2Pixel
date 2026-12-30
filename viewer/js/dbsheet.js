// Pixel2Pixel — shared database kept in a Google Sheet (or any .xlsx): LED cabinets, projectors, lenses, compatibilities,
// LED processors (v1.50.191).
// Pure functions: workbook tabs (rows[][]) -> validated libraries + report, diff between two databases, template rows.
// The workbook replaces the built-in libraries table by table (a missing / empty tab keeps the previous data).
import { validatePack, slug } from './panels.js';
import { PROCESSORS } from './model.js';

// ---------------------------------------------------------------- schema (header labels of the template; matching is
// accent / case / unit insensitive, and the technical key is accepted too)
const LIST = 'list', NUM = 'num', TXT = 'txt', BOOL = 'bool';
export const SCHEMA = {
  panels: {
    tab: 'Dalles LED', aliases: ['dalles', 'led', 'panneaux led', 'cabinets', 'led panels'],
    cols: [
      ['id', 'id', TXT], ['brand', 'Marque', TXT], ['model', 'Modèle', TXT], ['pitch', 'Pitch (mm)', NUM],
      ['cabW', 'Largeur dalle (mm)', NUM], ['cabH', 'Hauteur dalle (mm)', NUM], ['pxW', 'Pixels largeur', NUM], ['pxH', 'Pixels hauteur', NUM],
      ['kg', 'Poids (kg)', NUM], ['wMax', 'Conso max (W)', NUM], ['wAvg', 'Conso moyenne (W)', NUM],
      ['env', 'Usage (indoor / outdoor / both / floor)', TXT], ['ref', 'Fiabilité (official / third-party / generic)', TXT],
      ['derived', 'Pixels calculés (non publiés)', BOOL], ['source', 'Source', TXT], ['note', 'Note', TXT], ['active', 'Actif', BOOL],
      // cabling limits (data sheet of the cabinet), read by v1.42+; older versions ignore these columns
      ['leakMa', 'Fuite par dalle (mA)', NUM], ['chainData', 'Max dalles par chaîne data', NUM], ['chainPower', 'Max dalles par chaîne alim', NUM],
      // v1.50.202: pre-cabled frame (« 1×2 » = 2 cabinets across × down wired inside the frame); the row then describes the frame
      ['frame', 'Frame pré-câblé (dalles L×H)', TXT],
      // v1.50.234: custom cabinet shapes of the range (demi, quart, triangle, pointu, arrondi), read when the column exists
      ['shapes', 'Formes disponibles', TXT],
      // v1.50.318: physical structure for the 3D « LED pixels » view (empty = estimated by the app)
      ['pitchV', 'Pitch vertical (mm)', NUM], ['led', 'Boîtier LED (ex. SMD1921)', TXT], ['transp', 'Transparence (%)', NUM],
      ['modW', 'Largeur module (mm)', NUM], ['modH', 'Hauteur module (mm)', NUM], ['depth', 'Profondeur (mm)', NUM],
      ['frameMm', 'Cadre (mm)', NUM], ['seamMm', 'Joint de modules (mm)', NUM], ['pbW', "Bloc d'alim largeur (mm)", NUM], ['pbH', "Bloc d'alim hauteur (mm)", NUM]
    ]
  },
  models: {
    tab: 'Projecteurs', aliases: ['projecteur', 'vp', 'videoprojecteurs', 'projectors'],
    cols: [
      ['id', 'id', TXT], ['brand', 'Marque', TXT], ['model', 'Modèle', TXT], ['series', 'Série', TXT],
      ['resW', 'Résolution largeur (px)', NUM], ['resH', 'Résolution hauteur (px)', NUM], ['native', 'Résolution native', TXT],
      ['tech', 'Technologie', TXT], ['lumens', 'Lumens', NUM], ['lumStd', 'Norme lumens', TXT], ['kg', 'Poids (kg)', NUM], ['watts', 'Conso (W)', NUM],
      ['shiftConv', 'Convention shift (full / half)', TXT],
      ['shiftVmin', 'Shift V min (%)', NUM], ['shiftVmax', 'Shift V max (%)', NUM], ['shiftHmin', 'Shift H min (%)', NUM], ['shiftHmax', 'Shift H max (%)', NUM],
      ['aliases', 'Anciens id', LIST], ['notes', 'Notes', TXT], ['src', 'Sources', LIST], ['active', 'Actif', BOOL]
    ]
  },
  lenses: {
    tab: 'Optiques', aliases: ['optique', 'objectifs', 'lenses'],
    cols: [
      ['id', 'id', TXT], ['brand', 'Marque', TXT], ['name', 'Nom', TXT], ['partNos', 'Références', LIST], ['family', 'Famille', TXT],
      ['fixed', 'Focale fixe', BOOL], ['aliases', 'Anciens id', LIST], ['notes', 'Notes', TXT], ['src', 'Sources', LIST], ['active', 'Actif', BOOL]
    ]
  },
  compat: {
    tab: 'Compatibilités', aliases: ['compatibilites', 'compat', 'compatibility', 'projecteurs optiques'],
    cols: [
      ['proj', 'Projecteur id', TXT], ['lens', 'Optique id', TXT], ['trMin', 'Ratio min', NUM], ['trMax', 'Ratio max', NUM],
      ['shiftVmin', 'Shift V min (%)', NUM], ['shiftVmax', 'Shift V max (%)', NUM], ['shiftHmin', 'Shift H min (%)', NUM], ['shiftHmax', 'Shift H max (%)', NUM],
      ['note', 'Note', TXT], ['active', 'Actif', BOOL]
    ]
  }
};
// v1.50.191: LED processors (references with their ports and load capacity), same workbook as the cabinets
SCHEMA.procs = {
  tab: 'Processeurs', aliases: ['processeur', 'processors', 'processeurs led', 'controleurs', 'electroniques', 'led processors'],
  cols: [
    ['id', 'id', TXT], ['brand', 'Marque', TXT], ['model', 'Modèle', TXT],
    ['family', 'Famille de calcul (NovaStar / NovaStarA10sPro / NovaStar5G / Brompton / Megapixel / Colorlight / Generic)', TXT],
    ['eth', 'Ports cuivre (1G)', NUM], ['maxPx', 'Capacité max (px)', NUM],
    ['fibreConv', 'Convertisseur fibre', TXT], ['fibrePorts', 'Ports en mode fibre', NUM], ['fibrePer', 'Ports par convertisseur', NUM], ['fibreN', 'Sorties fibre', NUM],
    ['fibreOnly', 'Fibre seule', BOOL], ['fibreCopy', 'Fibre = copie des ports cuivre', BOOL], ['verify', 'À vérifier', BOOL],
    ['aliases', 'Anciens id', LIST], ['src', 'Source', TXT], ['note', 'Note', TXT], ['active', 'Actif', BOOL],
    // v1.50.199 (optional columns): video inputs « HDMI 2.0×3; DP 1.2; 12G-SDI » (« | » = other input card), max width / height
    ['inputs', 'Entrées vidéo', TXT], ['maxW', 'Largeur max (px)', NUM], ['maxH', 'Hauteur max (px)', NUM]
  ]
};
// v1.50.360: synoptic devices — the list of the published base (kept up to date by the workbook's script), editable:
// the rows marked « Modifié dans le classeur » correct the base in the app (name, category, size, weight, power, notes).
// The Atelier publishes these corrections into the base; the script then clears the mark once the base matches.
SCHEMA.gear = {
  tab: 'Appareils', aliases: ['appareils synoptique', 'devices', 'materiel', 'gear'],
  cols: [
    ['id', 'id', TXT], ['brand', 'Marque', TXT], ['model', 'Modèle', TXT], ['cat', 'Catégorie', TXT],
    ['u', 'Hauteur rack (U)', NUM], ['w', 'Largeur (mm)', NUM], ['h', 'Hauteur (mm)', NUM], ['d', 'Profondeur (mm)', NUM],
    ['kg', 'Poids (kg)', NUM], ['typW', 'Conso typique (W)', NUM], ['maxW', 'Conso max (W)', NUM], ['psu', 'Alimentations', NUM],
    ['url', 'Lien constructeur', TXT], ['notes', 'Notes', TXT], ['edited', 'Modifié dans le classeur', TXT]
  ]
};
export const TABLES = ['panels', 'models', 'lenses', 'compat', 'procs', 'gear'];

/** Rows of the « Processeurs » tab -> references in the PROC_REFS format. */
function parseProcs(rows, errors, warnings) {
  const fams = Object.keys(PROCESSORS), famOf = (v) => fams.find((f) => norm(f) === norm(v)) || null;
  const out = [], seen = new Set();
  for (const o of rows) {
    const at = `${SCHEMA.procs.tab} l.${o._row}`;
    if (!o.brand || !o.model) { errors.push(`${at} : marque ou modèle manquant`); continue; }
    const id = o.id || slug(o.brand) + '-' + slug(o.model);
    if (seen.has(id)) { errors.push(`${at} : id en double « ${id} »`); continue; }
    const eth = Math.max(0, Math.round(o.eth || 0)), fp = Math.max(0, Math.round(o.fibrePorts || 0));
    if (!eth && !fp) { errors.push(`${at} ${o.brand} ${o.model} : aucun port (cuivre ou fibre)`); continue; }
    let family = famOf(o.family);
    if (!family) { family = famOf(o.brand) || 'Generic'; if (o.family) warnings.push(`${at} ${o.brand} ${o.model} : famille « ${o.family} » inconnue → ${family}`); }
    if (!(o.maxPx > 0)) warnings.push(`${at} ${o.brand} ${o.model} : capacité max manquante (pas de contrôle de charge)`);
    const r = { id, brand: o.brand, model: o.model, family, eth, src: o.src || '' };
    if (o.maxPx > 0) r.maxPx = Math.round(o.maxPx);
    if (fp) {
      r.fibre = { n: Math.max(0, Math.round(o.fibreN || 0)), conv: o.fibreConv || 'Convertisseur fibre', ports: fp, per: Math.max(1, Math.round(o.fibrePer || 10)) };
      if (bool(o.fibreOnly, false) || !eth) r.fibre.only = true;
      if (bool(o.fibreCopy, false)) r.fibre.copy = true;
    }
    if (bool(o.verify, false)) r.verify = true;
    if (o.note) r.note = o.note;
    if (o.inputs) r.inputs = o.inputs;
    if (o.maxW > 0) r.maxW = Math.round(o.maxW);
    if (o.maxH > 0) r.maxH = Math.round(o.maxH);
    if (o.aliases && o.aliases.length) r.aliases = o.aliases;
    seen.add(id); out.push(r);
  }
  return out;
}

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '');
const num = (v) => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const n = parseFloat(String(v).replace(/\s/g, '').replace(',', '.').replace(/[^0-9.+-eE]/g, ''));
  return Number.isFinite(n) ? n : null;
};
const txt = (v) => (v == null ? '' : String(v).trim());
const list = (v) => txt(v).split(/[;\n|]+/).map((x) => x.trim()).filter(Boolean);
const bool = (v, dflt) => {
  if (v == null || v === '') return dflt;
  if (typeof v === 'boolean') return v;
  const s = norm(v);
  if (['non', 'no', 'false', 'faux', '0', 'n', 'off', 'x'].includes(s)) return false;
  return true;
};
const range = (a, b) => (a != null && b != null ? [Math.min(a, b), Math.max(a, b)] : null);

/** Find a tab by name (accent / case insensitive, aliases accepted). */
export function findTab(tabs, table) {
  const sc = SCHEMA[table];
  const wanted = [sc.tab, ...sc.aliases].map(norm);
  for (const name of Object.keys(tabs || {})) if (wanted.includes(norm(name))) return name;
  return null;
}

/** rows[][] -> [{ key: value }] using the header row (first row that has ≥ 2 known headers within the first 5). */
function readTable(rows, table) {
  const sc = SCHEMA[table];
  const byNorm = new Map();
  for (const [key, label] of sc.cols) { byNorm.set(norm(label), key); byNorm.set(norm(key), key); }
  let hi = -1, map = null;
  for (let i = 0; i < Math.min(5, rows.length); i++) {
    const m = (rows[i] || []).map((c) => byNorm.get(norm(c)) || null);
    if (m.filter(Boolean).length >= 2) { hi = i; map = m; break; }
  }
  if (hi < 0) return { items: [], header: false };
  const types = Object.fromEntries(sc.cols.map(([k, , ty]) => [k, ty]));
  const items = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    if (!r.some((c) => c != null && c !== '')) continue;
    const o = { _row: i + 1 };
    map.forEach((key, c) => {
      if (!key) return;
      const v = r[c], ty = types[key];
      o[key] = ty === NUM ? num(v) : ty === LIST ? list(v) : ty === BOOL ? v : txt(v);
    });
    items.push(o);
  }
  return { items, header: true, missing: sc.cols.filter(([k]) => !map.includes(k)).map(([, l]) => l) };
}

/**
 * Workbook -> database. tabs: { name: rows[][] }. Returns { db: { panels, models, lenses } (null per table when the tab
 * is absent / unreadable), counts, errors[], warnings[], tabsFound }.
 */
export function parseWorkbook(tabs) {
  const errors = [], warnings = [];
  const where = (table, row) => `${SCHEMA[table].tab} l.${row}`;
  const got = {};
  for (const tb of TABLES) {
    const name = findTab(tabs, tb);
    if (!name) { got[tb] = null; continue; }
    const r = readTable(tabs[name], tb);
    if (!r.header) { warnings.push(`Onglet « ${name} » : ligne d'en-têtes introuvable — onglet ignoré`); got[tb] = null; continue; }
    if (r.missing.length && r.missing.length < SCHEMA[tb].cols.length) {
      const important = r.missing.filter((l) => !/note|source|actif|fiabilit|anciens|famille|norme|technologie|native|serie|reference|entreesvideo|largeurmax|hauteurmax|framepre|formes|pitchvert|boitier|transparence|module|profondeur|cadre|joint|blocdalim/i.test(norm(l)));
      if (important.length) warnings.push(`Onglet « ${name} » : colonnes absentes — ${important.join(', ')}`);
    }
    got[tb] = r.items.filter((o) => bool(o.active, true));
  }

  // ---- LED cabinets (normalised by the pack validator: pitch from px / mm, env, ref…)
  let panels = null;
  if (got.panels) {
    const raw = got.panels.map((o) => ({ ...o, id: o.id || '', derived: bool(o.derived, false) || null }));
    const { pack, errors: pe } = validatePack({ name: 'Google Sheet', version: '1', panels: raw.map(({ _row, active: _a, ...p }) => Object.fromEntries(Object.entries(p).filter(([, v]) => v != null && v !== ''))) });
    pe.forEach((e) => errors.push(`${SCHEMA.panels.tab} : ${e}`));
    const seen = new Set();
    panels = [];
    for (const p of pack ? pack.panels : []) {
      if (seen.has(p.id)) { errors.push(`${SCHEMA.panels.tab} : id en double « ${p.id} » — seule la première ligne est gardée`); continue; }
      seen.add(p.id);
      if (p.ref === 'pack') p.ref = 'sheet';
      panels.push(p);
    }
  }

  // ---- lenses
  let lenses = null;
  const lensIds = new Map();     // id or alias -> id
  if (got.lenses) {
    lenses = [];
    for (const o of got.lenses) {
      if (!o.brand || !o.name) { errors.push(`${where('lenses', o._row)} : marque ou nom manquant`); continue; }
      const id = o.id || slug(o.brand) + '-' + slug(o.name);
      if (lensIds.get(id) === id) { errors.push(`${where('lenses', o._row)} : id en double « ${id} »`); continue; }
      const l = { id, brand: o.brand, name: o.name, partNos: o.partNos || [], family: o.family || '', fixed: bool(o.fixed, false), notes: o.notes || '', src: o.src || [], aliases: o.aliases || [] };
      lenses.push(l);
      lensIds.set(id, id);
      for (const a of l.aliases) if (!lensIds.has(a)) lensIds.set(a, id);
    }
  }

  // ---- projectors
  let models = null;
  const modelIds = new Map();
  if (got.models) {
    models = [];
    for (const o of got.models) {
      if (!o.brand || !o.model) { errors.push(`${where('models', o._row)} : marque ou modèle manquant`); continue; }
      if (!(o.resW > 0 && o.resH > 0)) { errors.push(`${where('models', o._row)} ${o.brand} ${o.model} : résolution manquante`); continue; }
      const id = o.id || slug(o.brand) + '-' + slug(o.model);
      if (modelIds.get(id) === id) { errors.push(`${where('models', o._row)} : id en double « ${id} »`); continue; }
      if (!(o.lumens > 0)) warnings.push(`${where('models', o._row)} ${o.brand} ${o.model} : lumens manquants (calcul d'éclairement à 0)`);
      const conv = norm(o.shiftConv);
      const m = { id, brand: o.brand, model: o.model, series: o.series || '', resW: Math.round(o.resW), resH: Math.round(o.resH), native: o.native || '', tech: o.tech || '',
        lumens: o.lumens || 0, lumStd: o.lumStd || '', kg: o.kg, watts: o.watts, shiftConv: conv === 'half' || conv === 'demi' ? 'half' : conv === 'full' || conv === 'plein' ? 'full' : null,
        lenses: [], notes: o.notes || '', src: o.src || [], aliases: o.aliases || [] };
      const sv = range(o.shiftVmin, o.shiftVmax), sh = range(o.shiftHmin, o.shiftHmax);
      if (sv) m.shiftV = sv;
      if (sh) m.shiftH = sh;
      for (const k of ['kg', 'watts']) if (m[k] == null) delete m[k];
      models.push(m);
      modelIds.set(id, id);
      for (const a of m.aliases) if (!modelIds.has(a)) modelIds.set(a, id);
    }
  }

  // ---- compatibilities (need both tables of the SAME source: the workbook ones, else the caller's current ones)
  let compat = null;
  if (got.compat) {
    compat = [];
    for (const o of got.compat) {
      if (!o.proj || !o.lens) { errors.push(`${where('compat', o._row)} : projecteur id ou optique id manquant`); continue; }
      if (!(o.trMin > 0)) { errors.push(`${where('compat', o._row)} ${o.proj} + ${o.lens} : ratio min manquant`); continue; }
      const c = { proj: o.proj, lens: o.lens, trMin: o.trMin, trMax: o.trMax != null && o.trMax > 0 ? Math.max(o.trMax, o.trMin) : o.trMin, _row: o._row };
      if (o.trMax != null && o.trMax > 0 && o.trMax < o.trMin) warnings.push(`${where('compat', o._row)} ${o.proj} + ${o.lens} : ratio max < ratio min (inversés)`), c.trMin = o.trMax, c.trMax = o.trMin;
      const sv = range(o.shiftVmin, o.shiftVmax), sh = range(o.shiftHmin, o.shiftHmax);
      if (sv) c.shiftV = sv;
      if (sh) c.shiftH = sh;
      compat.push(c);
    }
  }
  const procs = got.procs ? parseProcs(got.procs, errors, warnings) : null;
  // devices: only the rows changed in the workbook (the others are a copy of the published base)
  let gear = null;
  if (got.gear) {
    gear = [];
    for (const o of got.gear) {
      if (!o.id || !txt(o.edited)) continue;
      const g = { id: o.id };
      for (const k of ['brand', 'model', 'cat', 'url']) if (txt(o[k])) g[k] = txt(o[k]);
      g.notes = txt(o.notes);                                // an emptied note empties the device's note
      for (const k of ['u', 'w', 'h', 'd', 'kg', 'typW', 'maxW', 'psu']) if (o[k] != null) g[k] = o[k];
      gear.push(g);
    }
  }
  return { tables: { panels, models, lenses, compat, procs, gear }, maps: { modelIds, lensIds }, errors, warnings };
}

/**
 * Join projectors + lenses + compatibilities. Any of the three may come from the workbook or from the current database
 * (cur: { models, lenses } in the stored format, i.e. models[].lenses = [{ lens, trMin, trMax, shiftV?, shiftH? }]).
 */
export function buildDatabase(parsed, cur) {
  const { tables, errors, warnings } = parsed;
  const lenses = tables.lenses || cur.lenses;
  const baseModels = tables.models || cur.models;
  const lensIds = new Map();
  for (const l of lenses) { lensIds.set(l.id, l.id); for (const a of l.aliases || []) if (!lensIds.has(a)) lensIds.set(a, l.id); }
  const lensBrand = new Map(lenses.map((l) => [l.id, l.brand]));
  let models;
  if (tables.compat) {
    const byId = new Map(), ids = new Map();
    models = baseModels.map((m) => { const c = { ...m, lenses: [] }; byId.set(m.id, c); ids.set(m.id, m.id); for (const a of m.aliases || []) if (!ids.has(a)) ids.set(a, m.id); return c; });
    const seen = new Set();
    for (const c of tables.compat) {
      const mid = ids.get(c.proj), lid = lensIds.get(c.lens);
      if (!mid) { errors.push(`${SCHEMA.compat.tab} l.${c._row} : projecteur inconnu « ${c.proj} »`); continue; }
      if (!lid) { errors.push(`${SCHEMA.compat.tab} l.${c._row} : optique inconnue « ${c.lens} »`); continue; }
      const k = mid + '|' + lid;
      if (seen.has(k)) { warnings.push(`${SCHEMA.compat.tab} l.${c._row} : ${c.proj} + ${c.lens} en double — ligne ignorée`); continue; }
      seen.add(k);
      const m = byId.get(mid);
      if (lensBrand.get(lid) && lensBrand.get(lid) !== m.brand) warnings.push(`${SCHEMA.compat.tab} l.${c._row} : ${m.brand} ${m.model} avec une optique ${lensBrand.get(lid)}`);
      const r = { lens: lid, trMin: c.trMin, trMax: c.trMax };
      if (c.shiftV) r.shiftV = c.shiftV;
      if (c.shiftH) r.shiftH = c.shiftH;
      m.lenses.push(r);
    }
  } else {
    // keep the current compatibilities, dropping the ones whose projector / lens no longer exists
    const oldLenses = new Map((cur.models || []).map((m) => [m.id, m.lenses || []]));
    models = baseModels.map((m) => ({ ...m, lenses: (tables.models ? oldLenses.get(m.id) || [] : m.lenses || []).filter((r) => lensIds.has(r.lens)).map((r) => ({ ...r, lens: lensIds.get(r.lens) })) }));
  }
  for (const m of models) if (!m.lenses.length) warnings.push(`${m.brand} ${m.model} : aucune optique compatible`);
  return { panels: tables.panels, models, lenses, procs: tables.procs };
}

/** Stable hash of a database (detect a change without a version number to maintain in the sheet). */
export function dbHash(db) {
  const s = JSON.stringify([db.panels || null, db.models || null, db.lenses || null, ...(db.procs ? [db.procs] : []), ...(db.gear && db.gear.length ? [db.gear] : [])]);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 + c, 2246822519) ^ (h2 >>> 13); }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

/** Order-insensitive, whitespace-trimmed serialisation (a re-ordered column or a trailing space is not a change). */
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).filter((k) => v[k] != null && v[k] !== '' && k !== 'pack' && k !== 'packVersion').sort().map((k) => k + ':' + canon(v[k])).join(',') + '}' : typeof v === 'string' ? JSON.stringify(v.trim()) : JSON.stringify(v));
/** What changed between two databases: { panels: { added, changed, removed }, models: …, lenses: … }. */
export function dbDiff(a, b) {
  const out = {};
  for (const k of ['panels', 'models', 'lenses', 'procs']) {
    const A = new Map((a && a[k] || []).map((x) => [x.id, canon(x)])), B = new Map((b && b[k] || []).map((x) => [x.id, canon(x)]));
    let added = 0, changed = 0, removed = 0;
    for (const [id, v] of B) { if (!A.has(id)) added++; else if (A.get(id) !== v) changed++; }
    for (const id of A.keys()) if (!B.has(id)) removed++;
    out[k] = { added, changed, removed };
  }
  return out;
}

/** Template rows (header + data) of every tab from a database — used to build the workbook to import in Google Sheets. */
export function templateRows(db) {
  const head = (tb) => SCHEMA[tb].cols.map(([, l]) => l);
  const j = (a) => (Array.isArray(a) ? a.join('; ') : a ?? '');
  return {
    panels: [head('panels'), ...db.panels.map((p) => [p.id, p.brand, p.model, p.pitch, p.cabW, p.cabH, p.pxW, p.pxH, p.kg ?? '', p.wMax ?? '', p.wAvg ?? '', p.env || 'indoor', p.ref || '', p.derived ? 'oui' : '', p.source || '', p.note || '', 'oui', p.leakMa ?? '', p.chainData ?? '', p.chainPower ?? '', p.frame ? p.frame.c + '×' + p.frame.r : '', p.shapes || ''])],
    models: [head('models'), ...db.models.map((m) => [m.id, m.brand, m.model, m.series || '', m.resW, m.resH, m.native || '', m.tech || '', m.lumens || '', m.lumStd || '', m.kg ?? '', m.watts ?? '', m.shiftConv || '',
      m.shiftV ? m.shiftV[0] : '', m.shiftV ? m.shiftV[1] : '', m.shiftH ? m.shiftH[0] : '', m.shiftH ? m.shiftH[1] : '', j(m.aliases), m.notes || '', j(m.src), 'oui'])],
    lenses: [head('lenses'), ...db.lenses.map((l) => [l.id, l.brand, l.name, j(l.partNos), l.family || '', l.fixed ? 'oui' : 'non', j(l.aliases), l.notes || '', j(l.src), 'oui'])],
    compat: [head('compat'), ...db.models.flatMap((m) => (m.lenses || []).map((r) => [m.id, r.lens, r.trMin, r.trMax, r.shiftV ? r.shiftV[0] : '', r.shiftV ? r.shiftV[1] : '', r.shiftH ? r.shiftH[0] : '', r.shiftH ? r.shiftH[1] : '',
      '', 'oui']))],
    procs: [head('procs'), ...(db.procs || []).map((r) => [r.id, r.brand, r.model, r.family || '', r.eth || 0, r.maxPx || '', r.fibre ? r.fibre.conv : '', r.fibre ? r.fibre.ports : '', r.fibre ? r.fibre.per : '', r.fibre ? r.fibre.n || '' : '',
      r.fibre && r.fibre.only ? 'oui' : '', r.fibre && r.fibre.copy ? 'oui' : '', r.verify || (r.fibre && r.fibre.verify) ? 'oui' : '', j(r.aliases), r.src || '', r.note || '', 'oui', r.inputs || '', r.maxW || '', r.maxH || ''])]
  };
}
