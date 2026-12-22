// Pixel2Pixel — Motion-JPEG proxy player (v1.50.158). Fallback proxy when the machine has no H.264 encoder: the file is
// a plain sequence of JPEG frames (ffmpeg -f mjpeg); each frame is decoded by the browser (createImageBitmap) and drawn
// on a canvas, which the composition / 3D / projectors use like any test image. Same controls as a <video>: play(),
// pause(), currentTime, duration, paused, loop.

/** Byte offsets of the JPEG frames (SOI FF D8 FF … up to the next SOI). */
function indexFrames(b) {
  const at = [];
  for (let i = 0, n = b.length - 3; i < n; i++) if (b[i] === 0xFF && b[i + 1] === 0xD8 && b[i + 2] === 0xFF) { at.push(i); i += 3; }
  return at;
}

export class MjpegPlayer {
  constructor(bytes, { fps = 25, w = 0, h = 0, onFrame = null } = {}) {
    this.blob = new Blob([bytes], { type: 'image/jpeg' });
    this.at = indexFrames(bytes); this.at.push(bytes.length);
    this.n = Math.max(0, this.at.length - 1);
    this.fps = fps > 0 ? fps : 25;
    this.duration = this.n / this.fps;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w || 16; this.canvas.height = h || 16;
    this.ctx = this.canvas.getContext('2d');
    this.onFrame = onFrame;
    this.loop = true; this.paused = true;
    this.t0 = 0; this.pos = 0;            // playing: time = (now - t0) / 1000; paused: time = pos
    this.shown = -1; this.busy = false; this.want = 0;
    this.tick = this.tick.bind(this);
  }
  get frameCount() { return this.n; }
  get currentTime() { return this.paused ? this.pos : this.wrap((performance.now() - this.t0) / 1000); }
  set currentTime(v) { const x = this.wrap(+v || 0); if (this.paused) this.pos = x; else this.t0 = performance.now() - x * 1000; this.show(this.frameAt(x)); }
  wrap(x) { return this.duration > 0 ? (this.loop ? ((x % this.duration) + this.duration) % this.duration : Math.min(x, this.duration - 1e-6)) : 0; }
  frameAt(x) { return Math.min(this.n - 1, Math.max(0, Math.floor(x * this.fps + 1e-6))); }
  /** Decode and draw the first frame (size of the canvas = size of the frames). */
  async ready() { if (!this.n) throw new Error('mjpeg: no frame'); await this.draw(0); return this; }
  play() { if (!this.paused) return Promise.resolve(); this.paused = false; this.t0 = performance.now() - this.pos * 1000; requestAnimationFrame(this.tick); return Promise.resolve(); }
  pause() { if (this.paused) return; this.pos = this.currentTime; this.paused = true; }
  tick() {
    if (this.paused || this.dead) return;
    const x = (performance.now() - this.t0) / 1000;
    if (!this.loop && x >= this.duration) { this.pos = this.duration; this.paused = true; return; }
    this.show(this.frameAt(this.wrap(x)));
    requestAnimationFrame(this.tick);
  }
  show(i) { this.want = i; if (!this.busy && i !== this.shown) this.draw(i); }
  async draw(i) {
    this.busy = true;
    try {
      const bmp = await Promise.race([createImageBitmap(this.blob.slice(this.at[i], this.at[i + 1], 'image/jpeg')),
        new Promise((_r, rej) => setTimeout(() => rej(new Error('slow')), 1500))]);   // a stuck decode never blocks the player
      if (this.canvas.width !== bmp.width || this.canvas.height !== bmp.height) { this.canvas.width = bmp.width; this.canvas.height = bmp.height; }
      this.ctx.drawImage(bmp, 0, 0); bmp.close && bmp.close();
      this.shown = i;
      if (this.onFrame) this.onFrame(i);
    } catch (_) { this.shown = i; /* damaged frame: skipped */ }
    finally { this.busy = false; }
    if (this.want !== this.shown && !this.dead) this.draw(this.want);   // late: jump to the frame due now
  }
  destroy() { this.dead = true; this.paused = true; this.blob = null; }
}
