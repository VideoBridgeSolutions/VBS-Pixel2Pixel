// Tags of the technical file (v1.50.204): {lieu}, {dalles_spare}, {puissance_kw}… replaced by the project's values in the
// title block, the band of the front-view sheets and the page footer. One predefined list, grouped, with a French key and
// an English alias for each tag ({lieu} = {venue}), plus the user's own fields ({regie}, {num_plan}…).
// {tag|text} gives "text" when the value is empty; unknown tags are left as they are (visible on the sheet = typo).
import {
  cablingSummary, powerSummary, surfaceStats, surfaceMeters, hasDistros, procModelLabel, kva, scopeProject, logicalScreens
} from './model.js';

// [key, english alias, label FR, label EN]
export const TAG_GROUPS = [
  { id: 'job', fr: 'Projet / job', en: 'Project / job', tags: [
    ['projet', 'project', 'Nom du projet', 'Project name'],
    ['client', 'client', 'Client / production', 'Client / production'],
    ['lieu', 'venue', 'Lieu', 'Venue'],
    ['dates', 'dates', 'Dates', 'Dates'],
    ['indice', 'revision', 'Indice / version', 'Revision'],
    ['design', 'designer', 'Design / dessiné par', 'Design / drawn by'],
    ['contacts', 'contacts', 'Contacts (une ligne chacun)', 'Contacts (one per line)'],
    ['contact1', 'contact1', 'Contact 1', 'Contact 1'],
    ['contact2', 'contact2', 'Contact 2', 'Contact 2'],
    ['contact3', 'contact3', 'Contact 3', 'Contact 3'],
    ['contact4', 'contact4', 'Contact 4', 'Contact 4'],
    ['contact5', 'contact5', 'Contact 5', 'Contact 5']
  ] },
  { id: 'co', fr: 'Société', en: 'Company', tags: [
    ['societe', 'company', 'Société', 'Company'],
    ['societe_contact', 'company_contact', 'Coordonnées de la société', 'Company details']
  ] },
  { id: 'doc', fr: 'Document', en: 'Document', tags: [
    ['planche', 'sheet', 'Titre de la planche / section (DATA, POWER…)', 'Sheet / section title (DATA, POWER…)'],
    ['dossier', 'file', '« Dossier technique »', '“Technical file”'],
    ['date', 'date', "Date d'impression", 'Print date'],
    ['heure', 'time', "Heure d'impression", 'Print time'],
    ['page', 'page', 'N° de page (cartouche sur toutes les pages)', 'Page number (title block on every page)'],
    ['pages', 'pages', 'Nombre de pages (cartouche sur toutes les pages)', 'Page count (title block on every page)'],
    ['annee', 'year', 'Année', 'Year'],
    ['format', 'format', 'Format du papier', 'Paper format'],
    ['version_app', 'app_version', 'Version de Pixel2Pixel', 'Pixel2Pixel version'],
    ['bandeau', 'kicker', 'Mention du bandeau (- Vidéo -)', 'Band caption (- Video -)']
  ] },
  { id: 'scr', fr: 'Écrans et dalles', en: 'Screens and cabinets', tags: [
    ['nb_ecrans', 'screens_count', "Nombre d'écrans LED", 'Number of LED screens'],
    ['ecrans', 'screens', 'Noms des écrans', 'Screen names'],
    ['dalles', 'cabinets', 'Nombre de dalles', 'Number of cabinets'],
    ['spare', 'spare', 'Dalles de spare', 'Spare cabinets'],
    ['dalles_spare', 'cabinets_spare', 'Dalles + spare (total)', 'Cabinets + spare (total)'],
    ['dalles_detail', 'cabinets_detail', 'Dalles par modèle (332 × YESTECH MS4.8 - 500 × 500)', 'Cabinets per model'],
    ['modeles', 'models', 'Modèles de dalles', 'Cabinet models'],
    ['pitch', 'pitch', 'Pitch (mm)', 'Pitch (mm)'],
    ['surface_m2', 'area_m2', 'Surface LED (m²)', 'LED area (m²)'],
    ['pixels', 'pixels', 'Pixels LED (total)', 'LED pixels (total)'],
    ['poids_kg', 'weight_kg', 'Poids des dalles (kg)', 'Cabinet weight (kg)'],
    ['composition', 'composition', 'Taille de la composition (px)', 'Composition size (px)'],
    ['nb_outputs', 'outputs_count', 'Nombre de sorties vidéo', 'Number of video outputs'],
    ['outputs', 'outputs', 'Noms des sorties vidéo', 'Video output names']
  ] },
  { id: 'proc', fr: 'Traitement', en: 'Processing', tags: [
    ['processeur', 'processor', 'Modèle de processeur', 'Processor model'],
    ['nb_processeurs', 'processors_count', 'Nombre de processeurs', 'Number of processors'],
    ['ports_main', 'ports_main', 'Ports Main', 'Main ports'],
    ['ports_backup', 'ports_backup', 'Ports Backup', 'Backup ports'],
    ['redondance', 'redundancy', 'Redondance', 'Redundancy'],
    ['frequence', 'refresh', 'Fréquence (Hz)', 'Refresh (Hz)'],
    ['profondeur', 'bit_depth', 'Profondeur (bit)', 'Bit depth'],
    ['px_port', 'px_port', 'Pixels par port', 'Pixels per port']
  ] },
  { id: 'pow', fr: 'Alimentation', en: 'Power', tags: [
    ['puissance_kw', 'power_kw', 'Puissance max (kW)', 'Max power (kW)'],
    ['puissance_moy_kw', 'power_avg_kw', 'Puissance moyenne (kW)', 'Average power (kW)'],
    ['kva', 'kva', 'kVA', 'kVA'],
    ['intensite', 'amps_total', 'Intensité (A, par phase en tri)', 'Current (A, per phase in three-phase)'],
    ['circuits', 'circuits', 'Nombre de circuits', 'Number of circuits'],
    ['calibre', 'circuit_amps', 'Calibre des circuits (A)', 'Circuit rating (A)'],
    ['tension', 'voltage', 'Tension (V)', 'Voltage (V)'],
    ['phases', 'phases', 'Mono / tri', 'Single / three phase'],
    ['arrivee', 'supply', 'Arrivée électrique', 'Power supply'],
    ['distris', 'distros', 'Noms des distris', 'Distro names']
  ] }
];

const KEYS = new Map();   // any key or alias → canonical key
for (const g of TAG_GROUPS) for (const [k, en] of g.tags) { KEYS.set(k, k); KEYS.set(en, k); }

/** Clean key of a user field: "N° de plan" → "n_de_plan". */
export const fieldKey = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
export const isBuiltinTag = (k) => KEYS.has(k);

/**
 * Values of every tag for this project: { key: string }.
 * O = docOptions(p) (layout, front.spares, layout.fields), ctx = { t, appVersion, company, companyContact, sheet }.
 */
export function tagValues(p, O, ctx = {}) {
  const t = ctx.t || ((k) => k), LY = (O && O.layout) || {}, F = (O && O.front) || {};
  const en = t('pdf.locale') === 'en', loc = en ? 'en-GB' : 'fr-FR';
  const fmt = (v, d = 0) => Number(v || 0).toLocaleString(loc, { maximumFractionDigits: d, minimumFractionDigits: d });
  p = scopeProject(p, O && O.scope);
  const leds = p.surfaces.filter((s) => s.kind !== 'proj');
  const sum = cablingSummary(p), ps = powerSummary(p), pr = p.processor || {}, pw = p.power || {};
  // cabinets per model (+ spare % of the front-view sheets)
  const pct = +F.spares || 0, models = new Map();
  let m2 = 0, px = 0, kg = 0;
  for (const s of leds) {
    const st = surfaceStats(p, s), mm = surfaceMeters(p, s), pn = s.panel;
    m2 += mm.w * mm.h; px += s.w * s.h; kg += st.kg || 0;
    const k = pn ? `${pn.brand} ${pn.model}`.trim() : '—';
    const dim = pn && pn.cabW ? (pn.frame ? `${Math.round(pn.cabW / pn.frame.c)} × ${Math.round(pn.cabH / pn.frame.r)}` : `${pn.cabW} × ${pn.cabH}`) : '';
    // v1.60.1: one line per model AND cabinet size (tester: the 1000 × 500 and 500 × 500 of the same range were counted as one)
    const mk = k + '|' + dim + '|' + (pn ? pn.pitch : s.pitch);
    const e = models.get(mk) || { k, dim, tiles: 0, pitch: pn ? pn.pitch : s.pitch }; e.tiles += st.tiles || 0; models.set(mk, e);
  }
  const ml = [...models.values()].map((e) => ({ ...e, spare: pct > 0 ? Math.ceil(e.tiles * pct / 100) : 0 }));
  const spare = ml.reduce((a, e) => a + e.spare, 0), tiles = ml.reduce((a, e) => a + e.tiles, 0);
  const contacts = String(LY.contacts || LY.contact || '').split(/\n/).map((x) => x.trim()).filter(Boolean);
  const now = new Date(), V = Math.max(1, +pw.voltage || 230);
  const W = ps.W || ps.Wmax || 0;
  const tri = (+pw.phases || 1) >= 3 || (hasDistros(pw) && pw.distros.some((d) => (+d.ph || 3) >= 3));
  const red = pr.redundancy || 'none';
  const v = {
    projet: p.name || '', client: LY.client || '', lieu: LY.venue || '', dates: LY.dates || '', indice: LY.revision || '',
    design: LY.designer || ctx.company || '', contacts: contacts.join('\n'),
    societe: ctx.company || LY.company || '', societe_contact: ctx.companyContact || LY.contact || '',
    planche: ctx.sheet || '', dossier: t('fv.dossier'),
    page: '', pages: '', date: now.toLocaleDateString(loc), heure: now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }), annee: String(now.getFullYear()),
    format: ({ A4L: 'A4', A4P: 'A4', A3L: 'A3' })[LY.format] || 'A4', version_app: ctx.appVersion || '', bandeau: F.kicker || '',
    nb_ecrans: String(logicalScreens(p, leds).length), ecrans: logicalScreens(p, leds).map((x) => x.name).join(', '),   // v1.60.1: a composite screen counts once
    dalles: fmt(tiles), spare: spare ? fmt(spare) : '', dalles_spare: fmt(tiles + spare),
    dalles_detail: ml.map((e) => `${fmt(e.tiles)} × ${e.k}${e.dim ? ' - ' + e.dim : ''}`).join(' · '),
    modeles: ml.map((e) => (ml.filter((o) => o.k === e.k).length > 1 && e.dim ? `${e.k} (${e.dim})` : e.k)).filter((x, i, a) => a.indexOf(x) === i).join(', '),
    pitch: [...new Set(ml.map((e) => e.pitch).filter((x) => +x > 0))].map((x) => String(x).replace('.', en ? '.' : ',')).join(' / '),
    surface_m2: m2 ? fmt(m2, 1) : '', pixels: fmt(px), poids_kg: kg ? fmt(kg) : '',
    composition: p.composition ? `${p.composition.w} × ${p.composition.h}` : '',
    nb_outputs: String(p.outputs.length), outputs: p.outputs.map((o) => o.name).join(', '),
    processeur: procModelLabel(pr), nb_processeurs: String(sum.procs || 0),
    ports_main: String(sum.ports || 0), ports_backup: String(red === 'none' ? 0 : sum.ports || 0),
    redondance: t('pdf.red_' + red), frequence: String(pr.fps || ''), profondeur: String(pr.bitDepth || ''), px_port: fmt(sum.effPortPx),
    puissance_kw: ps.Wmax ? fmt(ps.Wmax / 1000, 1) : '', puissance_moy_kw: ps.Wavg ? fmt(ps.Wavg / 1000, 1) : '',
    kva: W ? fmt(kva(W, pw.pf), 1) : '', intensite: W ? fmt(W / V / (tri ? 3 : 1), 1) : '',
    circuits: String(ps.circuits || 0), calibre: String(pw.amps || 16), tension: String(pw.voltage || 230),
    phases: tri ? t('pdf.tri') : t('pdf.mono'),
    arrivee: pw.mainsA ? `${pw.mainsA} A ${tri ? t('pdf.tri') : t('pdf.mono')}` : '',
    distris: hasDistros(pw) ? pw.distros.map((d, i) => d.name || 'DISTRI ' + (i + 1)).join(', ') : ''
  };
  for (let i = 0; i < 5; i++) v['contact' + (i + 1)] = contacts[i] || '';
  // user fields: [{ key, label, value }] (layout.fields), the value itself may hold tags
  for (const f of (Array.isArray(LY.fields) ? LY.fields : [])) { const k = fieldKey(f.key || f.label); if (k && !KEYS.has(k)) v[k] = f.value || ''; }
  return v;
}

/** "{lieu} · {dates|à venir}" → values. Unknown tags stay as they are. */
export function fillTags(str, vals) {
  const one = (s) => String(s ?? '').replace(/\{([a-z0-9_]+)(?:\|([^}]*))?\}/gi, (m, k, alt) => {
    const kk = KEYS.get(k.toLowerCase()) || k.toLowerCase();
    if (!(kk in vals)) return m;
    const x = vals[kk];
    return x === '' || x == null ? (alt ?? '') : String(x);
  });
  return one(one(str));     // a user field may itself hold tags
}

/** Catalogue for the pickers: [{ id, label, tags: [{ k, en, label, value }] }] (+ the user's fields). */
export function tagCatalog(p, O, ctx = {}) {
  const en = (ctx.t ? ctx.t('pdf.locale') : 'fr') === 'en', vals = p ? tagValues(p, O, ctx) : {};
  const out = TAG_GROUPS.map((g) => ({ id: g.id, label: en ? g.en : g.fr, tags: g.tags.map(([k, a, fr, e]) => ({ k: en ? a : k, label: en ? e : fr, value: vals[k] || '' })) }));
  const fl = ((O && O.layout && O.layout.fields) || []).map((f) => ({ k: fieldKey(f.key || f.label), label: f.label || f.key, value: f.value || '' })).filter((f) => f.k && !KEYS.has(f.k));
  if (fl.length) out.push({ id: 'user', label: en ? 'My fields' : 'Mes champs', tags: fl });
  return out;
}
