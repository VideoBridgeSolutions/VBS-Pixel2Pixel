// Pixel2Pixel — media transport bar (v1.50.168): round play / pause, a slim track you click or drag, time and length.
// Redrawn on every animation frame (smooth), no native range input. Shared by the app and the Viewer.
const SVG = 'http://www.w3.org/2000/svg';
function icon(paths) {
  const s = document.createElementNS(SVG, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  for (const d of paths) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); s.append(p); }
  return s;
}
const PLAY = ['M8 5.5v13a1 1 0 0 0 1.53.85l10.2-6.5a1 1 0 0 0 0-1.7L9.53 4.65A1 1 0 0 0 8 5.5z'];
const PAUSE = ['M7 5h3.2a.8.8 0 0 1 .8.8v12.4a.8.8 0 0 1-.8.8H7a.8.8 0 0 1-.8-.8V5.8A.8.8 0 0 1 7 5z', 'M13.8 5H17a.8.8 0 0 1 .8.8v12.4a.8.8 0 0 1-.8.8h-3.2a.8.8 0 0 1-.8-.8V5.8a.8.8 0 0 1 .8-.8z'];
export const fmtClock = (x) => { x = Math.max(0, +x || 0); const m = Math.floor(x / 60), s = x - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };
/** o: { time(), duration(), playing(), play(on), seek(t), label? } → element (stops by itself once removed from the page). */
export function makeTransport(o) {
  const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
  const box = el('div', 'xp');
  const btn = el('button', 'xp-play'); btn.type = 'button';
  const mid = el('div', 'xp-mid'), track = el('div', 'xp-track'), fill = el('div', 'xp-fill'), knob = el('div', 'xp-knob');
  const times = el('div', 'xp-times'), cur = el('span', 'xp-cur'), dur = el('span', 'xp-dur');
  track.append(fill, knob); times.append(cur, dur); mid.append(track, times); box.append(btn, mid);
  let shown = null, drag = false, last = '';
  const setIcon = (on) => { if (shown === on) return; shown = on; btn.replaceChildren(icon(on ? PAUSE : PLAY)); btn.title = on ? 'Pause' : 'Lecture'; box.classList.toggle('on', on); };
  btn.addEventListener('click', () => { o.play(!o.playing()); setIcon(o.playing()); });
  const seekAt = (ev) => { const r = track.getBoundingClientRect(), d = o.duration(); if (!d || !r.width) return; const u = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width)); o.seek(u * d); paint(u); };
  track.addEventListener('pointerdown', (ev) => { drag = true; track.setPointerCapture(ev.pointerId); box.classList.add('drag'); seekAt(ev); });
  track.addEventListener('pointermove', (ev) => { if (drag) seekAt(ev); });
  const end = () => { drag = false; box.classList.remove('drag'); };
  track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
  const paint = (u) => { const pc = (Math.min(1, Math.max(0, u)) * 100).toFixed(3) + '%'; fill.style.width = pc; knob.style.left = pc; };
  const frame = () => {
    if (!box.isConnected && box.dataset.started) return;
    if (box.isConnected) box.dataset.started = '1';
    setIcon(!!o.playing());
    const d = o.duration() || 0, tt = d ? o.time() % d : 0;
    if (!drag) paint(d ? tt / d : 0);
    const txt = fmtClock(tt) + '|' + fmtClock(d);
    if (txt !== last) { last = txt; cur.textContent = fmtClock(tt); dur.textContent = fmtClock(d); }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return box;
}
