// Pixel2Pixel — loading animation (v1.50.173), in the identity of the app icon: a curved LED wall whose checkerboard
// columns light up one after the other in the icon's gradient (magenta → violet → blue → teal), then the mapping frame
// shows with its cyan corner handles and the test-pattern circle / diagonals.
// Built from HTML boxes animated on opacity / transform only: the browser runs such animations on its compositor, so
// they keep moving while the page is busy (decrypting a presentation, building the 3D…) — an SVG animation freezes then.
// No script, no asset. prefers-reduced-motion: the wall is shown lit, still.

const COLS = 12, ROWS = 6, X0 = 20, Y0 = 8, CW = 10, H = 60, SAG = 9, VW = 160, VH = 76;
const STOPS = [[224, 64, 251], [124, 77, 255], [47, 107, 255], [29, 233, 182]];
function rgbAt(u) {
  const f = Math.min(STOPS.length - 1.0001, Math.max(0, u * (STOPS.length - 1))), i = Math.floor(f), k = f - i;
  return STOPS[i].map((a, j) => Math.round(a + (STOPS[i + 1][j] - a) * k));
}
/** Wall at x: top and height (concave: the middle is shorter, like the icon). */
const colGeo = (x) => { const v = (x - (X0 + COLS * CW / 2)) / (COLS * CW / 2); const h = H - SAG * (1 - v * v) * 2; return { top: Y0 + (H - h) / 2, h }; };
const r2 = (x) => Math.round(x * 100) / 100;
const px = (x) => r2(x / VW * 100) + '%', py = (y) => r2(y / VH * 100) + '%';

/** Markup of the animation (a .p2pba box; its width sets its size). */
export function bootHtml() {
  let cols = '';
  for (let c = 0; c < COLS; c++) {
    const a = colGeo(X0 + c * CW), b = colGeo(X0 + (c + 1) * CW);
    const top = Math.min(a.top, b.top), bot = Math.max(a.top + a.h, b.top + b.h), hh = bot - top;
    const rgb = rgbAt(c / (COLS - 1)), on = `rgb(${rgb})`, dim = `rgba(${rgb},.5)`;
    const cell = 100 / ROWS, o = c % 2;   // checkerboard: one column starts lit, the next dim
    const bg = `repeating-linear-gradient(180deg,${o ? dim : on} 0 ${r2(cell)}%,${o ? on : dim} ${r2(cell)}% ${r2(2 * cell)}%)`;
    const clip = `polygon(0 ${r2((a.top - top) / hh * 100)}%,100% ${r2((b.top - top) / hh * 100)}%,100% ${r2((b.top + b.h - top) / hh * 100)}%,0 ${r2((a.top + a.h - top) / hh * 100)}%)`;
    cols += `<i class="c" style="left:${px(X0 + c * CW + 0.35)};top:${py(top)};width:${px(CW - 0.7)};height:${py(hh)};background:${bg};clip-path:${clip};animation-delay:${r2(c * 0.075)}s"></i>`;
  }
  const top = [], bot = [];
  for (let i = 0; i <= 24; i++) { const x = X0 + COLS * CW * i / 24, g = colGeo(x); top.push(`${r2(x)},${r2(g.top)}`); bot.unshift(`${r2(x)},${r2(g.top + g.h)}`); }
  const L = X0, R = X0 + COLS * CW, gl = colGeo(L), gr = colGeo(R), gm = colGeo(X0 + COLS * CW / 2), cx = X0 + COLS * CW / 2, cy = gm.top + gm.h / 2;
  const svg = (cls, inner) => `<div class="${cls}"><svg viewBox="0 0 ${VW} ${VH}" preserveAspectRatio="none">${inner}</svg></div>`;
  const guides = svg('gd', `<line x1="${L}" y1="${r2(gl.top)}" x2="${R}" y2="${r2(gr.top + gr.h)}"/><line x1="${L}" y1="${r2(gl.top + gl.h)}" x2="${R}" y2="${r2(gr.top)}"/><circle cx="${cx}" cy="${r2(cy)}" r="${r2(gm.h * 0.42)}"/>`);
  const frame = svg('fr', `<polygon points="${top.join(' ')} ${bot.join(' ')}"/>`);
  const dots = [[L, gl.top], [R, gr.top], [R, gr.top + gr.h], [L, gl.top + gl.h]].map(([x, y], i) => `<i class="hd" style="left:${px(x)};top:${py(y)};animation-delay:${r2(i * 0.06)}s"></i>`).join('');
  return `<div class="p2pba" aria-hidden="true">${cols}${guides}${frame}${dots}</div>`;
}
/** Kept for 1.50.172 callers. */
export const bootSvg = bootHtml;
/** Styles of the animation (2.6 s loop; opacity / transform only). */
export const BOOT_CSS = `.p2pba{position:relative;width:168px;aspect-ratio:${VW}/${VH};margin:0 auto}
.p2pba>i,.p2pba>div{position:absolute;display:block;will-change:opacity,transform}
.p2pba .c{opacity:0;transform-origin:50% 50%;animation:p2pc 2.6s cubic-bezier(.2,.7,.3,1) infinite}
.p2pba .gd,.p2pba .fr{inset:0;opacity:0}
.p2pba svg{width:100%;height:100%;display:block;overflow:visible}
.p2pba .fr polygon{fill:none;stroke:#3FF0E0;stroke-width:1.1;vector-effect:non-scaling-stroke}
.p2pba .fr{animation:p2pf 2.6s ease-out infinite}
.p2pba .gd line,.p2pba .gd circle{fill:none;stroke:rgba(255,255,255,.6);stroke-width:.7;vector-effect:non-scaling-stroke}
.p2pba .gd{animation:p2pg 2.6s ease infinite}
.p2pba .hd{width:6px;height:6px;margin:-3px 0 0 -3px;border-radius:50%;background:#3FF0E0;box-shadow:0 0 6px #3FF0E0;opacity:0;animation:p2ph 2.6s ease-out infinite}
@keyframes p2pc{0%{opacity:0;transform:scaleY(.2)}14%{opacity:1;transform:scaleY(1)}78%{opacity:1;transform:scaleY(1)}92%,100%{opacity:0;transform:scaleY(1)}}
@keyframes p2pf{0%,30%{opacity:0;transform:scale(1.08)}46%{opacity:1;transform:scale(1)}80%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(1)}}
@keyframes p2pg{0%,46%{opacity:0}60%,80%{opacity:1}92%,100%{opacity:0}}
@keyframes p2ph{0%,36%{opacity:0;transform:scale(0)}46%{opacity:1;transform:scale(1.6)}54%,80%{opacity:1;transform:scale(1)}92%,100%{opacity:0;transform:scale(1)}}
.p2pba.still>*{animation:none!important;opacity:1;transform:none}
@media (prefers-reduced-motion:reduce){.p2pba>*{animation:none!important;opacity:1;transform:none}}`;
