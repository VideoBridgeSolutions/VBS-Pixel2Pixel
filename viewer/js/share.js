// Pixel2Pixel — protected project for technicians (Viewer), shared by the desktop app and Pixel2Pixel Viewer.
//
// A .p2pview file holds a reduced copy of the project (what the Viewer shows: screens with their test pattern, logos and
// texts, data cabling, power, Resolume outputs, 3D stage) encrypted with AES-GCM 256. It cannot be opened, edited or
// exported by Pixel2Pixel (desktop); the sharing secrets, live inputs and recorded 3D takes are not in it.
//   prot 'app'      — app key: stops casual opening / editing (not a secret against a determined developer)
//   prot 'password' — key derived from a password (PBKDF2-SHA256, 250 000 rounds): only who has the password opens it
//   prot 'link'     — live share: random key carried by the link (#s=<id>.<key>), never sent to the server
// AES-GCM also authenticates: a modified file is refused.

export const SHARE_FORMAT = 'p2pview';
export const DEFAULT_VIEWER_URL = 'https://videobridgesolutions.github.io/VBS-Pixel2Pixel/viewer/';
export const DEFAULT_SHARE_SERVER = 'https://p2p-share.phalbig.workers.dev/';   // Cloudflare Worker + R2 (server/cloudflare)
const APP_KEY = 'P2P-VIEWER-1|Video Bridge Solutions|7f3c9a2e5b18d4c6a0e1f2b3c4d5e6f7';
const enc = new TextEncoder(), dec = new TextDecoder();

// ---------------------------------------------------------------- encoding helpers
export function b64u(bytes) {
  let s = ''; const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(str) {
  const s = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '==='.slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export const randomBytes = (n) => crypto.getRandomValues(new Uint8Array(n));
/** Random identifier / secret (base64url). */
export const randomToken = (bytes = 16) => b64u(randomBytes(bytes));

async function gzip(bytes) {
  if (typeof CompressionStream === 'undefined') return null;
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function gunzip(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function sha256(bytes) { return new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)); }

async function aesKey(prot, { password = '', key = '' } = {}, salt) {
  let raw;
  if (prot === 'password') {
    if (!password) throw Object.assign(new Error('password required'), { code: 'password' });
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  if (prot === 'link') {
    if (!key) throw Object.assign(new Error('link key required'), { code: 'key' });
    raw = unb64u(key);
    if (raw.length < 16) throw Object.assign(new Error('bad link key'), { code: 'key' });
    raw = await sha256(raw);
  } else raw = await sha256(enc.encode(APP_KEY));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

// ---------------------------------------------------------------- content
/** What the Viewer needs, nothing more: no sharing secrets, no live inputs (NDI / capture), no recorded 3D takes.
 *  Screens, logos / texts, outputs and slices stay: the technicians see the test patterns and the outputs as delivered.
 *  brandLock: the sender's licence is Free (the Viewer then draws the Pixel2Pixel output footer, as the app does). */
/** Private data that never leaves the studio (v1.50.198): access of the synoptic devices (admin page, login, password). */
export function stripPrivate(c) {
  const devs = [...((c.syn && c.syn.devices) || []), ...((Array.isArray(c.syns) ? c.syns : []).flatMap((e) => (e && e.data && e.data.devices) || []))];
  for (const d of devs) delete d.acc;
  return c;
}
export function viewerSubset(p, { models = true, stage = true, brandLock = true, present = null, media = null, contents = null } = {}) {
  const c = JSON.parse(JSON.stringify(p));
  delete c.share; delete c.synShares; delete c.presentShare; delete c.ui; delete c.app; delete c._media; delete c._mediaUrls; delete c._contents;   // write tokens never leave the studio
  // standalone presentation: what the client may see (left out = removed from the file when it can be, hidden otherwise)
  if (present) {
    c._present = { ...present };
    if (present.stage === false) stage = false;
    if (present.models === false) models = false;
    if (present.outputs === false) { c.outputs = []; c.slices = []; }
  }
  if (stage === false) { c.stage = {}; c._noStage = true; }   // no 3D stage for the technicians (placement, models, views, cues)
  else if (c.stage) {
    if (!models) c.stage.models = [];
    if (c.stage.video) c.stage.video = {};          // live inputs (NDI / capture) mean nothing on a tablet
    // contents played on the screens (v1.50.159): layout (media + feed mapping) here; the files next to it (HTML) or inline (link)
    if (contents && contents.length) {
      const byId = new Map((media || []).map((m) => [m.id, m]));
      c._contents = contents.map((ct) => ({ ...ct, layers: ct.layers.map((l) => { const m = byId.get(l.id); return m ? { ...l, mime: m.mime, data: b64u(m.bytes) } : { ...l }; }) }));
    }
    delete c.stage.take;                              // recorded 3D takes stay in the studio
  }
  stripPrivate(c);
  c._brandLock = brandLock !== false;
  c.viewerOnly = true;
  return c;
}

/** Project -> .p2pview text. prot: 'app' | 'password' | 'link'. */
export async function encodeViewerPackage(project, { prot = 'app', password = '', key = '', rev = 1, models = true, stage = true, brandLock = true, present = null, media = null, contents = null } = {}) {
  const body = enc.encode(JSON.stringify(viewerSubset(project, { models, stage, brandLock, present, media, contents })));
  const z = await gzip(body);
  const plain = z || body;
  const salt = randomBytes(16), iv = randomBytes(12);
  const k = await aesKey(prot, { password, key }, salt);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, plain));
  return JSON.stringify({ fmt: SHARE_FORMAT, v: 1, app: 'Pixel2Pixel', name: project.name || '', at: new Date().toISOString(), rev, prot,
    ...(prot === 'password' ? { salt: b64u(salt), kdf: 'PBKDF2-SHA256-250000' } : {}), iv: b64u(iv), z: !!z, data: b64u(ct) });
}

export function isViewerPackage(text) {
  if (typeof text !== 'string' || text.length > 2e8) return false;
  const head = text.slice(0, 200);
  return head.includes('"fmt"') && head.includes(SHARE_FORMAT);
}
export function packageInfo(text) { const o = JSON.parse(text); return { name: o.name, at: o.at, rev: o.rev, prot: o.prot }; }

/** .p2pview text -> project. Throws { code: 'password' | 'key' | 'bad' }. */
export async function decodeViewerPackage(text, { password = '', key = '' } = {}) {
  let o;
  try { o = JSON.parse(text); } catch (_) { throw Object.assign(new Error('not a package'), { code: 'bad' }); }
  if (!o || o.fmt !== SHARE_FORMAT) throw Object.assign(new Error('not a package'), { code: 'bad' });
  const k = await aesKey(o.prot, { password, key }, o.salt ? unb64u(o.salt) : null);
  let plain;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64u(o.iv) }, k, unb64u(o.data))); } catch (_) {
    throw Object.assign(new Error(o.prot === 'password' ? 'wrong password' : 'damaged or modified file'), { code: o.prot === 'password' ? 'password' : 'bad' });
  }
  if (o.z) plain = await gunzip(plain);
  const p = JSON.parse(dec.decode(plain));
  p.viewerOnly = true;   // p._brandLock: read by the Viewer before normalizeProject
  return { project: p, meta: { name: o.name, at: o.at, rev: o.rev, prot: o.prot } };
}

// ---------------------------------------------------------------- presentation .html opened by the Viewer
// iOS (Files, Mail, WhatsApp) shows an .html file in a preview that does not run JavaScript: the client opens the file in
// the Viewer instead (installed web app, works offline); the file is decrypted on the device, never sent anywhere.
const tagText = (html, id) => { const m = html.match(new RegExp(`<script[^>]*id="${id}"[^>]*>([\\s\\S]*?)</script>`)); return m ? m[1] : null; };
const unb64 = (s) => { const bin = atob(String(s).replace(/\s+/g, '')); const o = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) o[i] = bin.charCodeAt(i); return o; };
export function isPresentationHtml(text) {
  return typeof text === 'string' && text.length < 3e8 && text.includes('id="p2p-cfg"') && text.includes('id="p2p-data"');
}
/** { password: bool, title } of a presentation .html. */
export function presentationInfo(text) {
  const c = JSON.parse(tagText(text, 'p2p-cfg') || '{}');
  const ti = (text.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  return { password: !c.k, title: ti.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/ — Pixel2Pixel$/, '') };
}
/** Presentation .html -> the .p2pview package it carries (+ title). Throws { code: 'password' | 'bad' }. */
export async function unwrapPresentationHtml(text, password = '') {
  let c, data;
  try { c = JSON.parse(tagText(text, 'p2p-cfg')); data = unb64(tagText(text, 'p2p-data')); } catch (_) { throw Object.assign(new Error('not a presentation'), { code: 'bad' }); }
  const iv = unb64(c.iv);
  let key;
  if (c.k) {
    const raw = unb64(c.k).map((x, i) => x ^ iv[i % iv.length] ^ (i * 29 + 7) & 255);
    key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
  } else {
    if (!password) throw Object.assign(new Error('password required'), { code: 'password' });
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: unb64(c.s), iterations: c.it || 250000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  }
  let plain;
  try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data)); } catch (_) {
    throw Object.assign(new Error(c.k ? 'damaged or modified file' : 'wrong password'), { code: c.k ? 'bad' : 'password' });
  }
  const o = JSON.parse(dec.decode(await gunzip(plain)));
  if (!o || typeof o.embed !== 'string') throw Object.assign(new Error('not a presentation'), { code: 'bad' });
  // contents played on the screens (v1.50.157): one encrypted block each, next to the main one
  const media = [];
  for (let i = 0; i < (o.media || []).length; i++) {
    const m = o.media[i], b = tagText(text, 'p2p-m' + i);
    if (!b) continue;
    try { media.push({ id: m.id, name: m.name, note: m.note, kind: m.kind, mime: m.mime, bytes: new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(m.iv) }, key, unb64(b))) }); } catch (_) { /* damaged block: left out */ }
  }
  return { pkg: o.embed, title: o.title || '', media };
}

// ---------------------------------------------------------------- live share link
/** Viewer link of a live share: the key stays in the #fragment (browsers never send it to a server).
 *  The server rides along (g=<Apps Script deployment> or u=<server URL>) so a link works whatever server the Viewer was built with. */
export function shareLink(share, viewerUrl = DEFAULT_VIEWER_URL, server = '') {
  const srv = String(server || '');
  const g = (srv.match(/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]{20,})\/exec/) || [])[1];
  const tail = g ? '&g=' + g : (srv && srv !== DEFAULT_SHARE_SERVER ? '&u=' + b64u(enc.encode(srv)) : '');
  // v1.50.359: a server that makes link previews (Cloudflare) — the link opens its /v/<id> page (title and description seen in
  // WhatsApp, iMessage…), which goes on to the Viewer; the key stays after the #, never sent to the server
  if (share.card && !g && /^https:\/\//.test(srv || DEFAULT_SHARE_SERVER)) return `${String(srv || DEFAULT_SHARE_SERVER).replace(/[?#].*$/, '').replace(/\/+$/, '')}/v/${share.id}#${share.key}${tail}`;
  return `${String(viewerUrl || DEFAULT_VIEWER_URL).replace(/#.*$/, '')}#s=${share.id}.${share.key}${tail}`;
}
/** Share servers a link may point to (an arbitrary URL in a link must not make the Viewer talk to any host). */
export function allowedServer(url) {
  return /^https:\/\/(script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec|[a-z0-9-]+(\.[a-z0-9-]+)*\.workers\.dev\/?|([a-z0-9-]+\.)*videobridgesolutions\.com\/)/i.test(String(url || ''));
}
export function parseShareHash(hash) {
  const m = String(hash || '').match(/[#&]s=([A-Za-z0-9_-]{16,64})\.([A-Za-z0-9_-]{20,128})/);
  if (!m) return null;
  const g = (String(hash).match(/[#&]g=([A-Za-z0-9_-]{20,})/) || [])[1];
  const u = (String(hash).match(/[#&]u=([A-Za-z0-9_-]{8,400})/) || [])[1];
  let server = DEFAULT_SHARE_SERVER;
  if (g) server = `https://script.google.com/macros/s/${g}/exec`;
  else if (u) { try { const x = dec.decode(unb64u(u)); if (allowedServer(x)) server = x; } catch (_) { /* default */ } }
  return { id: m[1], key: m[2], server };
}
export function newShare() { return { id: randomToken(15), key: randomToken(24), token: randomToken(24), auto: true, rev: 0, at: null }; }
