// Pixel2Pixel Viewer / mobile app — shared database (v0.9.23): the same Google Sheet as the desktop app (LED cabinets,
// projectors, lenses, compatibilities, LED processors), read as CSV tab by tab (Google « gviz » export, CORS allowed),
// parsed by the desktop's dbsheet.js and kept on the device (localStorage) for offline use.
import * as P from './js/panels.js';
import * as M from './js/model.js';
import * as PJ from './js/projectors.js';
import * as DB from './js/dbsheet.js';

const SHEET_ID = '1-2f6zzQGeLMX9YZU3av7O26YSKIEsY86Dy7E6C3QDf8';   // VBS shared database (read-only link)
const KEY = 'p2pv.db', MY = 'p2pv.myPanels', MAX_AGE = 6 * 3600e3;

/** RFC 4180 CSV → rows[][] (quoted fields, doubled quotes, CR LF). */
export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.map((r) => r.map((v) => { const t = v.trim(); if (t === '') return null; const n = Number(t.replace(/\s/g, '')); return /^-?[\d\s]+([.,]\d+)?$/.test(t) && Number.isFinite(n) ? n : (/^(true|false|vrai|faux)$/i.test(t) ? /^(true|vrai)$/i.test(t) : t); }));
}

function apply(db) {
  if (!db) return;
  P.setBaseLibrary(db.panels || null);
  PJ.setDatabase(db.models ? { models: db.models, lenses: db.lenses } : null);
  M.setProcLibrary(db.procs || null);
}
/** Own cabinet models typed on the device (★ Mes modèles), kept with the database. */
export function myPanels() { try { return JSON.parse(localStorage.getItem(MY) || '[]'); } catch (_) { return []; } }
export function saveMyPanel(pn) {
  const list = myPanels().filter((x) => x.id !== pn.id); list.push(pn);
  try { localStorage.setItem(MY, JSON.stringify(list)); } catch (_) { /* full / private */ }
  P.setCustomPanels(list);
}
export function deleteMyPanel(id) { const list = myPanels().filter((x) => x.id !== id); try { localStorage.setItem(MY, JSON.stringify(list)); } catch (_) { /* private */ } P.setCustomPanels(list); }

/** Cached database + own models, at start-up (works offline). Returns the cache info or null. */
export function loadCached() {
  P.setCustomPanels(myPanels());
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (c && c.db) { apply(c.db); return c; } } catch (_) { /* none */ }
  return null;
}
/** Fetch the sheet (when online and older than 6 h, or force). Returns { ok, changed, counts } or { ok: false, error }. */
export async function sync(force = false) {
  let cur = null; try { cur = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { /* none */ }
  if (!force && cur && Date.now() - cur.at < MAX_AGE) return { ok: true, changed: false, counts: cur.counts, cached: true };
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return { ok: false, error: 'offline' };
  const tabs = {};
  try {
    await Promise.all(DB.TABLES.map(async (tb) => {
      const name = DB.SCHEMA[tb].tab;
      const r = await fetch(`https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(name)}`, { cache: 'no-store' });
      if (!r.ok) return;
      const txt = await r.text();
      if (txt && !/^\s*<!doctype|^\s*<html/i.test(txt)) tabs[name] = parseCsv(txt);
    }));
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
  if (!Object.keys(tabs).length) return { ok: false, error: 'empty' };
  const parsed = DB.parseWorkbook(tabs), T = parsed.tables;
  const bp = PJ.builtInProjectors();
  const base = { panels: P.PANEL_LIBRARY, models: bp.models, lenses: bp.lenses, procs: M.PROC_REFS_BUILTIN };
  const built = DB.buildDatabase(parsed, base);
  const db = { panels: T.panels && T.panels.length >= 20 ? T.panels : null, models: (T.models || T.lenses || T.compat) && built.models && built.models.length >= 10 ? built.models : null, lenses: null, procs: T.procs && T.procs.length ? T.procs : null };
  if (db.models) db.lenses = built.lenses;
  const hash = DB.dbHash(db), changed = !cur || cur.hash !== hash;
  const counts = { panels: (db.panels || P.PANEL_LIBRARY).length, models: (db.models || bp.models).length };
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), hash, db, counts })); } catch (_) { /* quota: keep in memory only */ }
  apply(db);
  return { ok: true, changed, counts };
}
