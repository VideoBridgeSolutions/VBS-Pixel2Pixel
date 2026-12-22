// Pixel2Pixel — media of one content kept in sync (v1.50.161). One clock per content; every video follows it: a small
// drift is caught up by nudging its playback rate (no visible jump), a large one by a seek; all of them loop together on
// the clock (the longest media sets the length; a shorter one holds its last frame until the loop).
export class MediaClock {
  constructor() { this.t0 = performance.now(); this.pos = 0; this.playing = true; this.dur = 0; }
  raw() { return this.playing ? (performance.now() - this.t0) / 1000 : this.pos; }
  time() { const x = this.raw(); return this.dur > 0 ? ((x % this.dur) + this.dur) % this.dur : Math.max(0, x); }
  play(on) { if (on === this.playing) return; if (on) this.t0 = performance.now() - this.pos * 1000; else this.pos = this.raw(); this.playing = on; }
  seek(x) { this.pos = Math.max(0, x); this.t0 = performance.now() - this.pos * 1000; }
  reset() { this.seek(0); }
}
/**
 * items: [{ ctl, fps? }] — ctl: a <video> (rate nudging) or a frame player (play / pause / currentTime / duration).
 * Called often (every ~100 ms and when something changes).
 * v1.50.174: the longest playing <video> is the MASTER — it always plays at rate 1, never nudged, and the clock follows it
 * (so its motion stays perfectly even); the other media follow the clock with a dead band of about one frame and gentle
 * rate corrections (± 4 %): before, every video was nudged back and forth around a free clock (currentTime only moves
 * frame by frame), and the motion looked uneven.
 */
export function syncMedia(clock, items) {
  clock.dur = Math.max(0, ...items.map((i) => +i.ctl.duration || 0).filter(Number.isFinite));
  const isVid = (c) => typeof c.playbackRate === 'number' && c.tagName === 'VIDEO';
  let master = null;
  for (const it of items) { const c = it.ctl, d = +c.duration || 0; if (isVid(c) && d && Number.isFinite(d) && (!master || d > (+master.duration || 0))) master = c; }
  if (master && clock.playing) {
    const d = +master.duration || 0, mt = +master.currentTime || 0;
    if (master.loop) master.loop = false;
    if (master.ended || mt >= d - 0.03) { try { master.currentTime = 0; } catch (_) { /* not seekable yet */ } clock.seek(0); }
    else if (!master.paused && !master.seeking && master.readyState >= 2) {
      let dm = mt - clock.time(); if (clock.dur > 0) { if (dm > clock.dur / 2) dm -= clock.dur; else if (dm < -clock.dur / 2) dm += clock.dur; }
      if (Math.abs(dm) > 0.06) clock.seek(mt);        // the clock follows the master (an invisible jump of the reference)
    }
  }
  const tgt = clock.time();
  for (const { ctl, fps } of items) {
    const d = +ctl.duration || 0; if (!d || !Number.isFinite(d)) continue;
    const isVideo = isVid(ctl);
    if (ctl.loop) ctl.loop = false;                  // the clock loops them all together
    const hold = tgt >= d - 0.02;                    // shorter than the content: last frame until the loop
    const want = hold ? Math.max(0, d - 0.04) : tgt;
    const run = clock.playing && !hold;
    if (run && ctl.paused) { try { const r = ctl.play(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* not ready */ } }
    if (!run && !ctl.paused) ctl.pause();
    let drift = (+ctl.currentTime || 0) - want;
    if (clock.dur > 0) { if (drift > clock.dur / 2) drift -= clock.dur; else if (drift < -clock.dur / 2) drift += clock.dur; }
    if (!isVideo) { if (Math.abs(drift) > 1 / (fps || 25)) ctl.currentTime = want; continue; }
    if (ctl === master && run) { if (ctl.playbackRate !== 1) ctl.playbackRate = 1; continue; }
    if (Math.abs(drift) > 0.3 || !run) { if (Math.abs(drift) > (run ? 0.3 : 0.02)) { try { ctl.currentTime = want; } catch (_) { /* not seekable yet */ } } if (ctl.playbackRate !== 1) ctl.playbackRate = 1; }
    else if (Math.abs(drift) > 0.05) { const r = 1 - Math.sign(drift) * Math.min(0.04, Math.abs(drift) * 0.4); if (Math.abs(ctl.playbackRate - r) > 0.005) ctl.playbackRate = r; }   // ahead → slower, late → faster
    else if (Math.abs(drift) < 0.02 && ctl.playbackRate !== 1) ctl.playbackRate = 1;
  }
  return tgt;
}
