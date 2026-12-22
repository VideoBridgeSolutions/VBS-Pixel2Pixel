// Pixel2Pixel — more test animations (v1.50.310). Each effect is a pure function of time (deterministic: the same picture
// for the same t, so MP4 / PNG exports are frame-exact and loop seamlessly over animPeriod()).
// Test modes: chase (cabling order), flash (sync), rgb, grid, ripple, checker, ticker.
// Easter eggs (original designs): bounce, stars, rain, fireworks, pong, snow, stack (« empile-dalles »).

export const FX_TYPES = ['chase', 'flash', 'rgb', 'grid', 'ripple', 'checker', 'ticker'];
export const FX_EGGS = ['bounce', 'stars', 'rain', 'fireworks', 'pong', 'snow', 'stack'];
/** Effects drawn in each screen's own frame whatever the space (they need the screen: corners, cabinets, cabling). */
export const FX_SCREEN_ONLY = ['blink', 'chase', 'stack'];   // stack: the board is the screen's own cabinet grid
/** Period at speed 1 (s); the loop length of an export is this / speed. */
// v1.50.311: twice as slow (the sync flash stays at one flash a second); the stacker: 1.6 s a piece at 1×
export const FX_PERIOD = { chase: 16, flash: 1, rgb: 10, grid: 8, ripple: 8, checker: 4, ticker: 20, bounce: 32, stars: 8, rain: 16, fireworks: 12, pong: 40, snow: 24, stack: 320 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const frac = (x) => x - Math.floor(x);
/** Deterministic pseudo-random 0..1 from integers. */
function rnd(...k) { let h = 2166136261; for (const v of k) { h ^= (v | 0) + 0x9e3779b9; h = Math.imul(h, 16777619); h ^= h >>> 13; } return ((h >>> 0) % 100000) / 100000; }
function rgba(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '#ffffff'); const n = m ? parseInt(m[1], 16) : 0xffffff;
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
}
const PAL = ['#FF4D4D', '#FFB020', '#F5E93A', '#3DDC84', '#35C8FF', '#6F7BFF', '#D65BFF', '#FF7EB6'];
const tri = (x) => { const f = frac(x); return f < 0.5 ? f * 2 : 2 - f * 2; };   // triangle wave 0..1..0

/**
 * Draw effect a.type in a flat frame W × H at time t. info: { s, chain, name } — the screen (screen frame) and its data
 * chain for 'chase', the text of the ticker.
 */
export function drawFx(ctx, W, H, a, t, info = {}) {
  const sp = Math.max(0.05, +a.speed || 1), col = a.color || '#FFFFFF';
  const P = (FX_PERIOD[a.type] || 4) / sp, ph = frac(t / P);      // phase 0..1 of the loop
  const m = Math.min(W, H);
  ctx.save();
  switch (a.type) {
    case 'chase': {   // cabinets light up one after the other in the cabling order, port by port
      const ch = info.chain; if (!ch || !ch.ports || !ch.ports.length) break;
      const all = []; ch.ports.forEach((port, k) => port.forEach((tl, i) => all.push({ tl, k, i })));
      const n = all.length, cur = Math.floor(ph * n);
      for (let j = 0; j <= cur && j < n; j++) {
        const { tl, k } = all[j], x0 = ch.xs[tl.c], x1 = ch.xs[tl.c + 1], y0 = ch.ys[tl.r], y1 = ch.ys[tl.r + 1];
        const head = j === cur;
        ctx.fillStyle = head ? rgba(col, 0.95) : rgba(PAL[k % PAL.length], 0.55);
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        if (head || x1 - x0 > 40) {
          ctx.fillStyle = head ? '#000' : 'rgba(0,0,0,0.75)';
          ctx.font = `bold ${Math.max(8, Math.min(x1 - x0, y1 - y0) * 0.32)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(`P${k + 1}·${all[j].i + 1}`, (x0 + x1) / 2, (y0 + y1) / 2);
        }
      }
      break;
    }
    case 'flash': {   // one white flash per second (2 frames at 50 fps), seconds and milliseconds in big
      const local = frac(t * sp);
      if (local < 0.04) { ctx.fillStyle = col; ctx.fillRect(0, 0, W, H); }
      const fs = m * 0.22;
      ctx.font = `bold ${fs}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = local < 0.04 ? '#000' : rgba(col, 0.9);
      ctx.fillText((t % 1000).toFixed(2).padStart(6, '0'), W / 2, H / 2);
      // second bar: where we are in the second
      ctx.fillStyle = rgba(col, 0.6); ctx.fillRect(0, H - m * 0.04, W * local, m * 0.04);
      break;
    }
    case 'rgb': {     // full red, green, blue, white, black — one second each
      const k = Math.floor(ph * 5);
      ctx.fillStyle = ['#FF0000', '#00FF00', '#0000FF', '#FFFFFF', '#000000'][k]; ctx.fillRect(0, 0, W, H);
      ctx.font = `bold ${m * 0.12}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = k === 3 ? '#000' : 'rgba(255,255,255,0.85)';
      ctx.fillText(['R', 'G', 'B', 'W', 'K'][k], W / 2, H / 2);
      break;
    }
    case 'grid': {    // thin lines moving diagonally: tearing, scaling, moiré
      const step = Math.max(8, m / 10), off = ph * step;
      ctx.strokeStyle = rgba(col, 0.85); ctx.lineWidth = Math.max(1, m / 400);
      ctx.beginPath();
      for (let x = -step + off; x < W + step; x += step) { ctx.moveTo(x, 0); ctx.lineTo(x, H); }
      for (let y = -step + off; y < H + step; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
      ctx.stroke();
      break;
    }
    case 'ripple': {  // rings leaving a point (cx, cy)
      const cx = W * clamp(a.cx ?? 0.5, 0, 1), cy = H * clamp(a.cy ?? 0.5, 0, 1);
      const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)), gap = Math.max(20, R / 4);
      ctx.lineWidth = Math.max(2, m * 0.02);
      for (let r = ph * gap; r < R + gap; r += gap) { ctx.strokeStyle = rgba(col, 0.9 * (1 - r / (R + gap))); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke(); }
      ctx.fillStyle = rgba(col, 0.95); ctx.beginPath(); ctx.arc(cx, cy, Math.max(3, m * 0.012), 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'checker': { // black / colour checker inverting every half period
      const n = Math.max(2, Math.round(Math.min(W, H) / Math.max(8, m / 6))), cs = m / n, inv = ph >= 0.5 ? 1 : 0;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = col;
      for (let y = 0, r = 0; y < H; y += cs, r++) for (let x = 0, c = 0; x < W; x += cs, c++) if ((r + c + inv) % 2) ctx.fillRect(x, y, cs + 0.5, cs + 0.5);
      break;
    }
    case 'ticker': {  // text crossing the frame right → left
      // v1.50.311: text height (share of the frame height) and vertical position (0 top … 1 bottom)
      const txt = String(a.text || info.name || 'PIXEL2PIXEL'), fs = H * clamp(a.tSize ?? 0.42, 0.03, 1);
      ctx.font = `bold ${fs}px sans-serif`; ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width, x = W - ph * (W + tw + fs);
      const y = fs / 2 + (H - fs) * clamp(a.tY ?? 0.5, 0, 1);
      ctx.fillStyle = rgba(col, 0.95); ctx.fillText(txt, x, y);
      break;
    }
    // ------------------------------------------------------------ easter eggs
    case 'bounce': {  // a name card bouncing on the edges, new colour at each wall, flash on a perfect corner
      const txt = String(a.text || info.name || 'PIXEL2PIXEL');
      const fs = m * 0.12; ctx.font = `bold ${fs}px sans-serif`;
      const bw = Math.min(W * 0.9, ctx.measureText(txt).width + fs * 1.2), bh = fs * 1.8;
      const fx = 3, fy = 5;   // round trips per loop (coprime: a corner twice per loop)
      const ux = tri(ph * fx / 1 * 1), uy = tri(ph * fy);
      const x = ux * (W - bw), y = uy * (H - bh);
      const hits = Math.floor(ph * fx * 2) + Math.floor(ph * fy * 2);
      const corner = (Math.min(frac(ph * fx * 2), 1 - frac(ph * fx * 2)) < 0.004) && (Math.min(frac(ph * fy * 2), 1 - frac(ph * fy * 2)) < 0.004);
      if (corner) { ctx.fillStyle = rgba(col, 0.25); ctx.fillRect(0, 0, W, H); }
      const c2 = PAL[hits % PAL.length];
      ctx.fillStyle = c2; roundRect(ctx, x, y, bw, bh, bh * 0.3); ctx.fill();
      ctx.fillStyle = '#000'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + bw / 2, y + bh / 2);
      break;
    }
    case 'stars': {   // stars rushing towards the audience from (cx, cy)
      const cx = W * clamp(a.cx ?? 0.5, 0, 1), cy = H * clamp(a.cy ?? 0.5, 0, 1), R = Math.hypot(W, H);
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = col; ctx.lineCap = 'round';
      const N = 260;
      for (let i = 0; i < N; i++) {
        const ang = rnd(i, 1) * Math.PI * 2, k = 1 + Math.floor(rnd(i, 2) * 3);   // k turns per loop: seamless
        const z = frac(ph * k + rnd(i, 3)), r0 = z * z * R, r1 = Math.min(R, r0 * (1 + 0.08 + z * 0.25));
        ctx.globalAlpha = clamp(z * 1.6, 0, 1); ctx.lineWidth = Math.max(1, m * 0.004 * (0.4 + z * 2));
        ctx.beginPath(); ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0); ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'rain': {    // columns of digits and cabinet names falling
      ctx.fillStyle = 'rgba(0,0,0,0.85)'; ctx.fillRect(0, 0, W, H);
      const fs = Math.max(10, m / 18), cols = Math.ceil(W / (fs * 0.9)), rows = Math.ceil(H / fs) + 1;
      ctx.font = `bold ${fs}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const glyphs = '0123456789ABCDEF·:+';
      for (let c = 0; c < cols; c++) {
        const k = 1 + Math.floor(rnd(c, 7) * 3), len = 6 + Math.floor(rnd(c, 8) * 14);
        const head = (frac(ph * k + rnd(c, 9)) * (rows + len)) | 0;
        for (let j = 0; j < len; j++) {
          const r = head - j; if (r < 0 || r >= rows) continue;
          const g = glyphs[Math.floor(rnd(c, r, Math.floor(ph * 40)) * glyphs.length)];
          ctx.fillStyle = j === 0 ? '#FFFFFF' : rgba(col === '#FFFFFF' || col === '#ffffff' ? '#3DDC84' : col, 1 - j / len);
          ctx.fillText(g, c * fs * 0.9 + fs * 0.45, r * fs);
        }
      }
      break;
    }
    case 'fireworks': {
      const N = 7;
      for (let b = 0; b < N; b++) {
        const life = frac(ph + b / N);   // each burst repeats once per loop, staggered
        if (life > 0.55) continue;
        const u = life / 0.55, bx = W * (0.1 + rnd(b, 11) * 0.8), by = H * (0.15 + rnd(b, 12) * 0.5), c2 = PAL[b % PAL.length];
        const R = m * (0.25 + rnd(b, 13) * 0.3) * Math.sqrt(u);
        ctx.fillStyle = c2; ctx.globalAlpha = 1 - u;
        for (let i = 0; i < 48; i++) {
          const ang = i / 48 * Math.PI * 2 + rnd(b, i) * 0.1, rr = R * (0.7 + rnd(b, i, 3) * 0.3);
          const x = bx + Math.cos(ang) * rr, y = by + Math.sin(ang) * rr + u * u * m * 0.15;
          ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, m * 0.008 * (1 - u * 0.6)), 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      break;
    }
    case 'pong': {    // ball and two paddles playing by themselves; sometimes a paddle misses: the other side scores
      const bs = Math.max(6, m * 0.035), pw = bs, plh = m * 0.25, mg = bs * 2;
      const legs = pongLegs(), L = legs.length, u = ph * L, i = Math.min(L - 1, Math.floor(u)), f = u - i, lg = legs[i];
      const xl = mg + pw, xr = W - mg - pw - bs, xc = (W - bs) / 2;
      const x0 = lg.serve ? xc : lg.dir > 0 ? xl : xr, x1 = lg.dir > 0 ? xr : xl;
      const over = lg.miss ? (lg.dir > 0 ? (W - x1) : -x1 - bs) * 1.05 : 0;   // a miss: the ball goes on past the paddle
      const x = lg.miss && f > 0.8 ? x1 + over * (f - 0.8) / 0.2 : x0 + (x1 - x0) * Math.min(1, f / (lg.miss ? 0.8 : 1));
      const y = tri(ph * 9 + 0.13) * (H - bs);
      const follow = (side) => {   // paddle of a side: on the ball when it comes to it (late on a miss), back to the middle otherwise
        const toIt = lg.dir === side, mid = H / 2 - plh / 2;
        if (!toIt) return clamp(mid + (y + bs / 2 - H / 2) * 0.35, 0, H - plh);
        const on = y + bs / 2 - plh / 2;
        if (!lg.miss) return clamp(on, 0, H - plh);
        const away = on + (y < H / 2 ? 1 : -1) * plh * 1.3 * Math.min(1, f * 1.4);
        return clamp(away, 0, H - plh);
      };
      ctx.fillStyle = rgba(col, 0.25); for (let yy = 0; yy < H; yy += bs * 2) ctx.fillRect(W / 2 - bs / 4, yy, bs / 2, bs);
      ctx.fillStyle = col;
      ctx.fillRect(mg, follow(-1), pw, plh); ctx.fillRect(W - mg - pw, follow(1), pw, plh); ctx.fillRect(x, y, bs, bs);
      // score: points of each side up to now (a point counts once the ball is past the paddle)
      let sl = 0, sr = 0; for (let j = 0; j <= i; j++) if (legs[j].miss && (j < i || f > 0.9)) { if (legs[j].dir > 0) sl++; else sr++; }
      const fsz = m * 0.18; ctx.font = `bold ${fsz}px ui-monospace, Menlo, monospace`; ctx.textBaseline = 'top';
      ctx.textAlign = 'right'; ctx.fillText(String(sl), W / 2 - fsz * 0.6, m * 0.04);
      ctx.textAlign = 'left'; ctx.fillText(String(sr), W / 2 + fsz * 0.6, m * 0.04);
      break;
    }
    case 'snow': {    // flakes falling with a drift; a layer builds up at the bottom, then melts with the loop
      const N = Math.round(clamp(W * H / (m * m) * 60, 60, 900));
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < N; i++) {
        const k = 1 + Math.floor(rnd(i, 21) * 2), yy = frac(ph * k * 3 + rnd(i, 22)) * (H + 10) - 5;
        const xx = (rnd(i, 23) * W + Math.sin((ph * 6 + rnd(i, 24)) * Math.PI * 2) * m * 0.03 + W) % W;
        ctx.globalAlpha = 0.6 + rnd(i, 25) * 0.4; ctx.beginPath(); ctx.arc(xx, yy, Math.max(1.2, m * 0.006 * (0.5 + rnd(i, 26))), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      const hpile = m * 0.12 * Math.sin(ph * Math.PI);   // grows, then melts
      ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += Math.max(4, W / 60)) ctx.lineTo(x, H - hpile * (0.75 + 0.25 * Math.sin(x / W * 9 + 1.3)));
      ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      break;
    }
    case 'stack': drawStack(ctx, W, H, ph, col, m, info.chain); break;
    default: break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- ping-pong: the rallies of one loop
// Each leg is one crossing; a hit sends the ball back, a miss gives the point to the other side and the next leg is a
// serve from the middle. The last leg is always a miss towards the right, so the loop starts again on a serve.
let PONG = null;
function pongLegs() {
  if (PONG) return PONG;
  const L = 24, miss = Array.from({ length: L }, (_, i) => i > 0 && rnd(i, 77) < 0.3);
  miss[L - 1] = true;
  const hitsBefore = miss.slice(0, L - 1).filter((v) => !v).length;
  if (hitsBefore % 2) miss[L - 2] = !miss[L - 2];   // the last leg goes right: an even number of hits before it
  const legs = []; let dir = 1, serve = true;
  for (let i = 0; i < L; i++) { legs.push({ dir, serve, miss: miss[i] }); if (miss[i]) { serve = true; } else { serve = false; dir = -dir; } }
  PONG = legs; return legs;
}

// ---------------------------------------------------------------- « empile-dalles »: LED cabinets falling and stacking
// A falling-block game of our own: the feel of the classic (pieces spawn at the top, slide and turn while they fall,
// full rows clear), with its own look — the board is the screen's cabinet grid, the seven pieces of 4 blocks are groups
// of 4 LED cabinets drawn as cabinets (modules, seams) in port colours, a cleared row lights up like a test flash,
// no next-piece box, no score panel. The game plays itself (a placement heuristic) and the whole loop is precomputed:
// a frame only depends on t.
const BASE = [
  [[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]],
  [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]]
];   // the seven pieces of 4 blocks (I, O, T, S, Z, J, L)
const norm = (sh) => { const mx = Math.min(...sh.map((q) => q[0])), my = Math.min(...sh.map((q) => q[1])); return sh.map(([x, y]) => [x - mx, y - my]).sort((p, q) => p[1] - q[1] || p[0] - q[0]); };
const ROTS = BASE.map((sh) => { const out = []; let cur = sh; for (let i = 0; i < 4; i++) { const n = norm(cur); if (!out.some((o) => JSON.stringify(o) === JSON.stringify(n))) out.push(n); cur = cur.map(([x, y]) => [-y, x]); } return out; });
const STACK_N = 200;   // pieces per loop; the last step is a full-board wipe, so the loop starts again on an empty board
/** Board evaluation (El-Tetris features): a placement that keeps the stack low, flat and without holes. */
function evalBoard(g, cols, rows, landY, lines) {
  let rowT = 0, colT = 0, holes = 0, wells = 0;
  for (let r = 0; r < rows; r++) { let prev = 1; for (let c = 0; c < cols; c++) { const f = g[r][c] !== -1 ? 1 : 0; if (f !== prev) rowT++; prev = f; } if (!prev) rowT++; }
  for (let c = 0; c < cols; c++) {
    let prev = 0; for (let r = 0; r < rows; r++) { const f = g[r][c] !== -1 ? 1 : 0; if (f !== prev) colT++; prev = f; } if (!prev) colT++;
    let seen = false; for (let r = 0; r < rows; r++) { if (g[r][c] !== -1) seen = true; else if (seen) holes++; }
    for (let r = 0; r < rows; r++) {
      const L = c === 0 || g[r][c - 1] !== -1, Rr = c === cols - 1 || g[r][c + 1] !== -1;
      if (g[r][c] === -1 && L && Rr) { let d = 0; for (let k = r; k < rows && g[k][c] === -1; k++) d++; wells += d; }
    }
  }
  return -4.5 * (rows - landY) + 3.4 * lines - 3.2 * rowT - 9.3 * colT - 7.9 * holes - 3.4 * wells;
}
const stackCaches = new Map();   // board size -> plan (several screens, several boards)
/** Plan of the game for a board, computed as far as step `upto` (incremental: a frame only computes what it needs). */
// v1.50.311: `mask` (rows × cols booleans, optional) marks the cells inside the screens of a group; the others are walls
// (-2): they hold blocks up like the floor, are never drawn, and a row is full when all its cells inside the screens are.
function stackPlan(cols, rows, upto = STACK_N - 1, mask = null) {
  const mk = mask ? mask.map((r) => r.map((v) => (v ? 1 : 0)).join('')).join('|') : '';
  const key = cols + 'x' + rows + (mk ? '#' + mk : '');
  const empty = () => Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_, x) => (mask && !mask[y][x] ? -2 : -1)));
  const full = (r) => r.some((v) => v !== -2) && r.every((v) => v !== -1);
  const clearRows = (g, cl) => {   // per column, the blocks above fall along the cells of that column inside the screens
    const g2 = g.map((r) => r.slice());
    for (let x = 0; x < cols; x++) {
      const cells = []; for (let y = 0; y < rows; y++) if (g[y][x] !== -2) cells.push(y);
      const vals = cells.filter((y) => !cl.includes(y)).map((y) => g[y][x]);
      while (vals.length < cells.length) vals.unshift(-1);
      cells.forEach((y, i) => { g2[y][x] = vals[i]; });
    }
    return g2;
  };
  let P = stackCaches.get(key);
  if (!P) { P = { key, steps: [], grid: empty(), lastKinds: [] }; stackCaches.set(key, P); if (stackCaches.size > 24) stackCaches.delete(stackCaches.keys().next().value); }
  if (P.steps.length > upto) return P;
  let grid = P.grid, lastKinds = P.lastKinds;
  const steps = P.steps;
  const fits = (g, sh, x, y) => sh.every(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && X < cols && Y < rows && (Y < 0 || g[Y][X] === -1); });
  const dropY = (g, sh, x) => { let y = -4; if (!fits(g, sh, x, y)) return null; while (fits(g, sh, x, y + 1)) y++; return y; };
  const bestFor = (kind, n) => {
    let best = null;
    ROTS[kind].forEach((sh, ri) => {
      const w = Math.max(...sh.map((q) => q[0])) + 1;
      for (let x = 0; x <= cols - w; x++) {
        const y = dropY(grid, sh, x); if (y == null || sh.some(([, dy]) => y + dy < 0)) continue;
        const g2 = grid.map((r) => r.slice()); for (const [dx, dy] of sh) g2[y + dy][x + dx] = 0;
        const cl = []; g2.forEach((r, i) => { if (full(r)) cl.push(i); });
        const lines = cl.length, g3 = lines ? clearRows(g2, cl) : g2;
        const score = evalBoard(g3, cols, rows, y, lines) + rnd(n, kind, ri, x) * 0.01;
        if (!best || score > best.score) best = { sh, ri, x, y, score };
      }
    });
    return best;
  };
  for (let n = steps.length; n < Math.min(STACK_N - 1, upto + 1); n++) {
    // the next piece: one of the three kinds that suit the board best (looks random, keeps the game going for ever)
    const cand = [];
    for (let kind = 0; kind < BASE.length; kind++) { if (lastKinds.slice(-2).every((k2) => k2 === kind) && lastKinds.length >= 2) continue; const b = bestFor(kind, n); if (b) cand.push({ kind, b }); }
    cand.sort((p, q) => q.b.score - p.b.score);
    const pick = cand.length ? cand[Math.min(cand.length - 1, Math.floor(rnd(n, 33) * 3))] : null;
    if (!pick) { steps.push({ wipe: true, before: grid }); grid = empty(); lastKinds = []; continue; }
    const { kind, b: best } = pick; lastKinds.push(kind);
    const colr = Math.floor(rnd(n, 32) * PAL.length);
    const before = grid.map((r) => r.slice());
    for (const [dx, dy] of best.sh) grid[best.y + dy][best.x + dx] = colr;
    const cleared = []; grid.forEach((r, i) => { if (full(r)) cleared.push(i); });
    const placed = grid.map((r) => r.slice());
    if (cleared.length) grid = clearRows(grid, cleared);
    steps.push({ kind, rots: ROTS[kind], ri: best.ri, colr, x0: Math.max(0, Math.floor(cols / 2) - 1), x: best.x, y: best.y, before, placed, cleared });
  }
  if (upto >= STACK_N - 1 && steps.length === STACK_N - 1) steps.push({ wipe: true, before: grid });   // end of the loop: a radar sweep clears the board, the game goes on from empty
  P.grid = grid; P.lastKinds = lastKinds;
  return P;
}
/** Radar sweep from the bottom up across the whole screen (u: 0..1), white band with a soft tail. */
function radarUp(ctx, X0, Y0, W, H, u, col) {   // over the board X0, Y0, W × H
  const bw = H * 0.35, lead = Y0 + H - u * (H + bw), tail = lead + bw;
  const g = ctx.createLinearGradient(0, tail, 0, lead);
  g.addColorStop(0, rgba(col, 0)); g.addColorStop(0.8, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0.95));
  const a = Math.max(Y0, lead), b = Math.min(Y0 + H, tail);
  if (b > a) { ctx.fillStyle = g; ctx.fillRect(X0, a, W, b - a); }
}
function drawStack(ctx, W, H, ph, col, m, grid) {
  // the board is the screen's cabinet grid: one block = one real cabinet (xs / ys = cabinet edges); no grid: square cells
  let xs = grid && grid.xs, ys = grid && grid.ys;
  if (!xs || xs.length < 3 || !ys || ys.length < 3) {
    const c0 = Math.max(8, m / 12), nc = Math.max(4, Math.floor(W / c0)), nr = Math.max(4, Math.floor(H / c0));
    xs = Array.from({ length: nc + 1 }, (_, i) => i * W / nc); ys = Array.from({ length: nr + 1 }, (_, i) => i * H / nr);
  }
  const cols = xs.length - 1, rows = ys.length - 1, mask = grid && grid.mask && grid.mask.length === rows ? grid.mask : null;
  const BX = xs[0], BY = ys[0], BW = xs[cols] - BX, BH = ys[rows] - BY;
  const cellOf = (cx, cy) => { const c = Math.max(0, Math.min(cols - 1, cx)); return { x: xs[c], y: cy >= 0 ? ys[Math.min(rows - 1, cy)] : ys[0] + cy * (ys[1] - ys[0]), w: xs[c + 1] - xs[c], h: cy >= 0 ? ys[Math.min(rows, cy + 1)] - ys[Math.min(rows - 1, cy)] : ys[1] - ys[0] }; };
  const u = ph * STACK_N, k = Math.min(STACK_N - 1, Math.floor(u)), f = u - k;
  const { steps } = stackPlan(cols, rows, k, mask), st = steps[k];
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(BX, BY, BW, BH);
  const cab = (cx, cy, c, glow) => {   // one block = one cabinet of the screen: face, 2×2 modules, corner dots
    const q = cellOf(cx, cy), cm = Math.min(q.w, q.h), g = cm * 0.05, base = PAL[c % PAL.length];
    ctx.fillStyle = glow ? '#FFFFFF' : base; ctx.fillRect(q.x + g, q.y + g, q.w - 2 * g, q.h - 2 * g);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(q.x + g, q.y + g, q.w - 2 * g, (q.h - 2 * g) * 0.18);
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(1, cm * 0.035);
    ctx.beginPath(); ctx.moveTo(q.x + q.w / 2, q.y + g); ctx.lineTo(q.x + q.w / 2, q.y + q.h - g); ctx.moveTo(q.x + g, q.y + q.h / 2); ctx.lineTo(q.x + q.w - g, q.y + q.h / 2); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; const d = cm * 0.06;
    for (const [px, py] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) ctx.fillRect(q.x + q.w * px - d / 2, q.y + q.h * py - d / 2, d, d);
  };
  if (st.wipe) {   // end of the loop: the radar goes up and takes the stack with it
    const lead = BY + BH - f * (BH + BH * 0.35);
    st.before.forEach((r, y) => r.forEach((c, x) => { if (c >= 0 && ys[y] < lead) cab(x, y, c, false); }));
    radarUp(ctx, BX, BY, BW, BH, f, col);
    return;
  }
  // timeline of a piece: 0..0.55 falls while sliding and turning to its place, 0.55..0.62 lands,
  // 0.62..1 full rows: they light up and a radar sweep goes up the screen, then they go
  const tFall = 0.55, tLand = 0.62;
  const board = f < tLand ? st.before : st.placed;
  board.forEach((r, y) => r.forEach((c, x) => { if (c >= 0) cab(x, y, c, f >= tLand && st.cleared.includes(y)); }));
  if (f >= tLand && st.cleared.length) radarUp(ctx, BX, BY, BW, BH, (f - tLand) / (1 - tLand), col);
  if (f < tLand) {
    const g = Math.min(1, f / tFall);
    const nr = st.ri, ri = Math.min(nr, Math.floor(g * 3 * (nr + 1)));              // turns early in the fall
    const sh = st.rots[ri % st.rots.length];
    const xx = Math.round(st.x0 + (st.x - st.x0) * Math.min(1, g * 2.2));          // slides one cabinet at a time
    const top = -3, yy = Math.floor(top + (st.y - top) * (f < tFall ? g * g : 1));   // falls cabinet by cabinet, speeding up
    for (const [dx, dy] of sh) if (yy + dy >= 0 && !(mask && !mask[Math.min(rows - 1, yy + dy)][xx + dx])) cab(xx + dx, yy + dy, st.colr, false);
  }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
/** Plan of the game for a board (tests). */
export function stackSteps(cols, rows, mask = null) { return stackPlan(cols, rows, STACK_N - 1, mask).steps; }
