// Pixel2Pixel — 3D render look: environment / sky / haze, LED bloom, floor reflections, light spill from the screens, crowd.
import * as THREE from '../vendor/three/three.module.js';
import { EffectComposer } from '../vendor/three/addons/EffectComposer.js';
import { RenderPass } from '../vendor/three/addons/RenderPass.js';
import { UnrealBloomPass } from '../vendor/three/addons/UnrealBloomPass.js';
import { OutputPass } from '../vendor/three/addons/OutputPass.js';
import { Reflector } from '../vendor/three/addons/Reflector.js';
import { RectAreaLightUniformsLib } from '../vendor/three/addons/RectAreaLightUniformsLib.js';
import { mergeGeometries } from '../vendor/three/addons/BufferGeometryUtils.js';
import * as M from './model.js';

const MAX_SPILL = 24;
const QUALITY = { draft: { dpr: 1, refl: 512, bloomScale: 0.5 }, normal: { dpr: 1.5, refl: 1024, bloomScale: 0.75 }, high: { dpr: 2, refl: 2048, bloomScale: 1 } };

function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }

/** Smooth tube through sections { p: [x, y, z], rx, rz, e? } (rx across, rz along the reference axis: depth for an upright
 *  tube, height for a horizontal one; e = superellipse exponent, 2 = ellipse). Closed ends. Indexed, smooth normals. */
function tube(secs, seg = 18) {
  const pos = [], idx = [], n = secs.length, P = secs.map((s) => new THREE.Vector3(...s.p));
  const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i < n; i++) {
    const t = (i === 0 ? P[1].clone().sub(P[0]) : i === n - 1 ? P[n - 1].clone().sub(P[n - 2]) : P[i + 1].clone().sub(P[i - 1])).normalize();
    const ref = Math.abs(t.dot(Z)) > 0.8 ? Y : Z;
    const A = ref.clone().addScaledVector(t, -ref.dot(t)).normalize(), B = new THREE.Vector3().crossVectors(A, t).normalize();
    if (B.x < 0 && Math.abs(B.x) > 0.5) B.negate();
    const s = secs[i], e = s.e || 2;
    for (let k = 0; k < seg; k++) {
      const th = (k / seg) * Math.PI * 2, c = Math.cos(th), sn = Math.sin(th);
      const cx = Math.sign(c) * Math.pow(Math.abs(c), 2 / e), sz = Math.sign(sn) * Math.pow(Math.abs(sn), 2 / e);
      const v = P[i].clone().addScaledVector(B, cx * s.rx).addScaledVector(A, sz * s.rz);
      pos.push(v.x, v.y, v.z);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) {
    const a = i * seg + k, b = i * seg + (k + 1) % seg, c = a + seg, d = b + seg;
    idx.push(a, c, b, b, c, d);
  }
  const c0 = pos.length / 3; pos.push(...P[0].toArray()); const c1 = pos.length / 3; pos.push(...P[n - 1].toArray());
  for (let k = 0; k < seg; k++) { idx.push(c0, k, (k + 1) % seg); idx.push(c1, (n - 1) * seg + (k + 1) % seg, (n - 1) * seg + k); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  return g;
}
/** Adult figure, 1 unit = full height (top of the head at 1.0), scaled by the person's height. Continuous surfaces built on
 *  body sections (torso with chest / waist / buttocks, skull and jaw, thighs, knees, calves, shoes, arms, hands with thumb).
 *  Faces +Z. arms: raised arms. v1.50.231 */
function humanGeometry(arms) {
  const parts = [];
  const S = (x, y, z, rx, rz, e) => ({ p: [x, y, z], rx, rz, e });
  // torso (crotch → neck base), slightly squarish sections
  parts.push(tube([S(0, 0.455, -0.002, 0.03, 0.03, 2), S(0, 0.47, -0.004, 0.07, 0.06, 2.2), S(0, 0.495, -0.013, 0.094, 0.079, 2.3), S(0, 0.53, -0.01, 0.099, 0.077, 2.3),
    S(0, 0.575, 0.0, 0.092, 0.068, 2.2), S(0, 0.615, 0.003, 0.084, 0.064, 2.2), S(0, 0.66, 0.006, 0.088, 0.068, 2.2), S(0, 0.705, 0.011, 0.095, 0.074, 2.3),
    S(0, 0.745, 0.011, 0.1, 0.074, 2.4), S(0, 0.775, 0.004, 0.103, 0.066, 2.5), S(0, 0.8, -0.004, 0.093, 0.056, 2.3), S(0, 0.818, -0.006, 0.065, 0.047, 2.1),
    S(0, 0.832, -0.006, 0.04, 0.039, 2), S(0, 0.84, -0.005, 0.03, 0.032, 2)], 24));
  // neck
  parts.push(tube([S(0, 0.825, -0.008, 0.034, 0.036), S(0, 0.85, -0.004, 0.031, 0.033), S(0, 0.878, 0.004, 0.03, 0.032)], 16));
  // head: chin, jaw, cheeks, eyes, skull (back of the head behind the neck)
  parts.push(tube([S(0, 0.866, 0.034, 0.012, 0.012), S(0, 0.872, 0.026, 0.03, 0.03), S(0, 0.884, 0.014, 0.042, 0.046), S(0, 0.9, 0.006, 0.05, 0.056),
    S(0, 0.918, 0.002, 0.055, 0.061), S(0, 0.936, 0.0, 0.058, 0.064), S(0, 0.955, -0.003, 0.059, 0.066), S(0, 0.972, -0.006, 0.055, 0.062),
    S(0, 0.987, -0.008, 0.043, 0.05), S(0, 0.997, -0.008, 0.024, 0.028), S(0, 1.0, -0.008, 0.006, 0.007)], 22));
  const nose = new THREE.SphereGeometry(0.01, 10, 8); nose.scale(0.8, 1.5, 1.1); nose.translate(0, 0.926, 0.064); parts.push(nose);
  for (const sx of [-1, 1]) { const ear = new THREE.SphereGeometry(0.012, 10, 8); ear.scale(0.5, 1.4, 1); ear.translate(sx * 0.058, 0.932, -0.004); parts.push(ear); }
  // legs and shoes
  for (const sx of [-1, 1]) {
    parts.push(tube([S(sx * 0.044, 0.55, -0.006, 0.03, 0.036), S(sx * 0.05, 0.5, -0.004, 0.054, 0.064), S(sx * 0.051, 0.45, 0.004, 0.054, 0.06), S(sx * 0.05, 0.39, 0.007, 0.049, 0.053),
      S(sx * 0.049, 0.33, 0.007, 0.042, 0.045), S(sx * 0.048, 0.293, 0.009, 0.037, 0.039), S(sx * 0.048, 0.268, 0.004, 0.037, 0.041), S(sx * 0.047, 0.225, -0.006, 0.04, 0.045),
      S(sx * 0.047, 0.18, -0.006, 0.037, 0.04), S(sx * 0.046, 0.125, -0.004, 0.029, 0.031), S(sx * 0.046, 0.08, -0.003, 0.022, 0.024), S(sx * 0.046, 0.05, -0.004, 0.021, 0.023)], 18));
    parts.push(tube([S(sx * 0.047, 0.03, -0.038, 0.022, 0.018), S(sx * 0.047, 0.032, -0.024, 0.031, 0.029), S(sx * 0.048, 0.03, 0.02, 0.035, 0.028), S(sx * 0.049, 0.023, 0.07, 0.037, 0.021),
      S(sx * 0.05, 0.017, 0.11, 0.031, 0.015), S(sx * 0.05, 0.014, 0.132, 0.016, 0.01)], 16));
  }
  // arms + hands (palm toward the thigh; raised: palms forward-in)
  for (const sx of [-1, 1]) {
    const dn = [[0.07, 0.806, -0.004, 0.022, 0.026], [0.096, 0.797, -0.003, 0.04, 0.044], [0.11, 0.752, -0.004, 0.037, 0.041], [0.118, 0.69, -0.008, 0.033, 0.035], [0.124, 0.638, -0.012, 0.028, 0.03],
      [0.128, 0.605, -0.008, 0.029, 0.03], [0.132, 0.548, 0.003, 0.025, 0.023], [0.135, 0.49, 0.012, 0.019, 0.016]];
    const up = [[0.07, 0.806, -0.004, 0.022, 0.026], [0.096, 0.8, -0.003, 0.04, 0.044], [0.116, 0.848, 0.0, 0.037, 0.041], [0.14, 0.9, 0.004, 0.033, 0.035], [0.16, 0.948, 0.008, 0.028, 0.03],
      [0.167, 0.98, 0.01, 0.029, 0.03], [0.178, 1.04, 0.014, 0.025, 0.023], [0.188, 1.095, 0.018, 0.019, 0.016]];
    const pts = (arms ? up : dn).map(([x, y, z, rx, rz]) => S(sx * x, y, z, rx, rz));
    const delt = new THREE.SphereGeometry(0.039, 24, 18); delt.scale(1.0, 0.92, 1.05); delt.translate(sx * (arms ? 0.1 : 0.098), arms ? 0.8 : 0.788, -0.003); parts.push(delt);   // rounded shoulder
    parts.push(tube(pts, 16));
    const w = pts[pts.length - 1].p, dir = arms ? 1 : -1;
    parts.push(tube([S(w[0], w[1], w[2], 0.011, 0.02), S(w[0] + sx * 0.001, w[1] + dir * 0.03, w[2] + 0.004, 0.013, 0.026, 2.4), S(w[0] + sx * 0.001, w[1] + dir * 0.062, w[2] + 0.006, 0.011, 0.023, 2.4),
      S(w[0], w[1] + dir * 0.085, w[2] + 0.008, 0.007, 0.014)], 14));
    parts.push(tube([S(w[0], w[1] + dir * 0.012, w[2] + 0.018, 0.008, 0.008), S(w[0] - sx * 0.004, w[1] + dir * 0.035, w[2] + 0.03, 0.007, 0.007), S(w[0] - sx * 0.006, w[1] + dir * 0.05, w[2] + 0.034, 0.005, 0.005)], 10));
  }
  for (const p of parts) { if (p.getAttribute('uv')) p.deleteAttribute('uv'); p.computeVertexNormals(); }
  return mergeGeometries(parts, false);
}

/** Person (1 unit tall, scaled per instance). arms: raised arms variant. detail: anatomical figure (placed people, the 1.80 m
 *  silhouette); otherwise the light low-poly figure used by the instanced crowd. */
export function personGeometry(arms, detail = false) {
  if (detail) return humanGeometry(arms);
  const parts = [];
  const body = new THREE.CapsuleGeometry(0.105, 0.42, 3, 8); body.scale(1, 1, 0.62); body.translate(0, 0.56, 0); parts.push(body);
  const head = new THREE.SphereGeometry(0.065, 8, 6); head.translate(0, 0.935, 0); parts.push(head);
  const legL = new THREE.CapsuleGeometry(0.045, 0.34, 2, 6); legL.translate(-0.055, 0.215, 0); parts.push(legL);
  const legR = legL.clone(); legR.translate(0.11, 0, 0); parts.push(legR);
  if (arms) {
    for (const sx of [-1, 1]) {
      const a = new THREE.CapsuleGeometry(0.032, 0.36, 2, 6);
      a.rotateZ(sx * -0.32); a.translate(sx * 0.16, 1.02, 0); parts.push(a);
    }
  } else {
    for (const sx of [-1, 1]) { const a = new THREE.CapsuleGeometry(0.032, 0.34, 2, 6); a.translate(sx * 0.135, 0.56, 0); parts.push(a); }
  }
  const g = mergeGeometries(parts.map((p) => p.toNonIndexed ? p.toNonIndexed() : p), false);
  g.computeVertexNormals();
  return g;
}

export class StageFX {
  constructor(stage) {
    this.s = stage;
    const scene = stage.scene;
    RectAreaLightUniformsLib.init();
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x30343c, 1.4); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffffff, 1.4); this.sun.position.set(8, 20, 12); scene.add(this.sun);
    this.spillRoot = new THREE.Group(); scene.add(this.spillRoot);
    this.spill = [];
    this.crowdRoot = new THREE.Group(); scene.add(this.crowdRoot);
    this.time = { value: 0 };
    this.lastSpill = 0;
  }

  // ------------------------------------------------------------------ settings -> scene
  apply(p) {
    const r = p.stage.render, st = p.stage;
    const s = this.s, scene = s.scene;
    // sky
    const skyKey = JSON.stringify([r.sky, r.skyTop, r.skyBottom, st.bg]);
    if (skyKey !== this.skyKey) {
      this.skyKey = skyKey;
      if (scene.background && scene.background.isTexture) scene.background.dispose();
      if (r.sky === 'gradient') {
        const c = document.createElement('canvas'); c.width = 4; c.height = 256;
        const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 256);
        gr.addColorStop(0, r.skyTop); gr.addColorStop(1, r.skyBottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
        const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; scene.background = tx;
      } else scene.background = new THREE.Color(st.bg || '#14171e');
    }
    // haze
    if (r.haze > 0.001) {
      const col = new THREE.Color(r.hazeColor || '#20242e');
      if (!scene.fog) scene.fog = new THREE.FogExp2(col, 0);
      scene.fog.color.copy(col); scene.fog.density = r.haze * 0.05;
    } else scene.fog = null;
    // lights
    this.hemi.intensity = 1.4 * r.ambient;
    this.sun.intensity = 1.4 * r.sun;
    this.sun.color.set(r.sunColor || '#ffffff');
    // camera
    if (this.lastFov !== r.fov) { this.lastFov = r.fov; s.persp.fov = r.fov; s.persp.updateProjectionMatrix(); }   // saved views may set their own fov
    // quality / bloom / reflections
    const q = QUALITY[r.quality] || QUALITY.normal;
    const qKey = r.quality;
    if (qKey !== this.qKey) { this.qKey = qKey; this.composer = null; this.reflKey = null; s.resize(); }
    this.bloomOn = !!r.bloom;
    if (this.bloomOn && !this.composer) this.makeComposer(q);
    if (this.bloomPass) { this.bloomPass.strength = r.bloomStrength; this.bloomPass.radius = r.bloomRadius; this.bloomPass.threshold = r.bloomThreshold; }
    this.applyReflector(p, q);
    this.spillOn = !!r.spill;
    if (!this.spillOn) this.clearSpill();
    this.buildCrowd(p);
  }

  makeComposer(q) {
    const s = this.s, rd = s.renderer3;
    const w = s.canvas.clientWidth || 2, h = s.canvas.clientHeight || 2;
    this.composer = new EffectComposer(rd);
    this.composer.addPass(new RenderPass(s.scene, s.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w * q.bloomScale, h * q.bloomScale), 0.5, 0.4, 0.2);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    this.composer.setPixelRatio(rd.getPixelRatio());
    this.composer.setSize(w, h);
  }

  applyReflector(p, q) {
    const r = p.stage.render, st = p.stage, s = this.s;
    const fy = M.floorLevel(st);
    const key = JSON.stringify([r.reflect && st.floor, q.refl, fy]);
    const floor = s.ref.getObjectByName('floor');
    if (key !== this.reflKey) {
      this.reflKey = key;
      if (this.reflector) { s.scene.remove(this.reflector); this.reflector.dispose(); this.reflector = null; }
      if (r.reflect && st.floor) {
        const w = s.canvas.clientWidth || 1024, h = s.canvas.clientHeight || 768;
        const k = q.refl / Math.max(w, h);
        this.reflector = new Reflector(new THREE.PlaneGeometry(400, 400), { textureWidth: Math.round(w * k), textureHeight: Math.round(h * k), color: 0x8a8a8a, clipBias: 0.003 });
        this.reflector.rotation.x = -Math.PI / 2; this.reflector.position.y = fy - 0.004;
        s.scene.add(this.reflector);
      }
    }
    if (floor) {
      // the floor becomes partly transparent over the mirror
      floor.material.transparent = !!this.reflector;
      floor.material.opacity = this.reflector ? 1 - Math.min(0.95, r.reflectAmount) : 1;
      floor.material.depthWrite = !this.reflector;
      floor.material.color.set(st.floorColor || '#22262f');
      floor.material.needsUpdate = true;
    }
  }
  /** Called after the reference scene (floor) is rebuilt. */
  refreshFloor(p) { this.reflKey = null; this.applyReflector(p, QUALITY[p.stage.render.quality] || QUALITY.normal); }

  // ------------------------------------------------------------------ light spill (RectAreaLight per screen, colour = average of its pixels)
  clearSpill() { for (const l of this.spill) { this.spillRoot.remove(l); l.dispose(); } this.spill = []; }
  updateSpill(p, now, force = false) {
    if (!this.spillOn || (!force && now - this.lastSpill < 250)) return;
    this.lastSpill = now;
    const r = p.stage.render;
    const s = this.s;
    const items = [];
    for (const sf of p.surfaces) {
      const e = s.screens.get(sf.id);
      if (!e || sf.visible === false || sf.kind === 'proj') continue;
      const obj = e.mapped && e.mapped.visible ? e.mapped : (e.group.visible ? e.front : null);
      if (!obj) continue;
      const m = M.surfaceMeters(p, sf);
      items.push({ e, obj, area: m.w * m.h, m, sf });
    }
    items.sort((a, b) => b.area - a.area);
    // v1.50.230: a curved screen emits from several flat segments that follow the curve (one flat light left the floor in front of
    // its ends unlit: a straight-edged « shadow » under the curve). Frames cached per geometry; budget MAX_SPILL lights in all.
    const use = [];
    for (const it of items) {
      if (!it.e.spillGeo || it.e.spillGeo.src !== it.obj.geometry) it.e.spillGeo = { src: it.obj.geometry, frames: geoFrames(it.obj.geometry) };
      const fr = it.e.spillGeo.frames, left = MAX_SPILL - use.length;
      if (left <= 0) break;
      const list = fr.length <= left ? fr : [geoFrame(it.obj.geometry)];
      for (const f of list) use.push({ ...it, f });
    }
    while (this.spill.length < use.length) { const l = new THREE.RectAreaLight(0xffffff, 0, 1, 1); this.spillRoot.add(l); this.spill.push(l); }
    while (this.spill.length > use.length) { const l = this.spill.pop(); this.spillRoot.remove(l); l.dispose(); }
    if (!this.sampler) { this.sampler = document.createElement('canvas'); this.sampler.width = this.sampler.height = 6; this.sctx = this.sampler.getContext('2d', { willReadFrequently: true }); }
    const glow = Math.max(0.1, p.stage.glow ?? 1);
    use.forEach((it, i) => {
      const l = this.spill[i];
      // average colour of the screen pixels
      const lc = it.e.liveM && s.liveColor ? s.liveColor(p, it.sf, it.e) : null;   // live NDI / capture source
      if (lc) l.color.setRGB(lc[0], lc[1], lc[2], THREE.SRGBColorSpace);
      else {
        this.sctx.drawImage(it.e.texCanvas, 0, 0, 6, 6);
        const d = this.sctx.getImageData(0, 0, 6, 6).data;
        let R = 0, G = 0, B = 0;
        for (let k = 0; k < d.length; k += 4) { R += d[k]; G += d[k + 1]; B += d[k + 2]; }
        const n = d.length / 4;
        l.color.setRGB(R / n / 255, G / n / 255, B / n / 255, THREE.SRGBColorSpace);
      }
      // placement: centre + average normal of the emitting geometry (or of this segment of it), in world space
      const f = it.f;
      it.obj.updateMatrixWorld(true);
      const c = f.c.clone().applyMatrix4(it.obj.matrixWorld);
      const nrm = f.n.clone().transformDirection(it.obj.matrixWorld);
      l.position.copy(c).addScaledVector(nrm, 0.12);
      l.lookAt(c.clone().addScaledVector(nrm, 5));
      if (f.seg) { const sc = new THREE.Vector3(); it.obj.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), sc); l.width = Math.max(0.2, f.w * Math.abs(sc.x)); l.height = Math.max(0.2, f.h * Math.abs(sc.y)); }
      else { l.width = Math.max(0.2, Math.min(f.w, it.m.w)); l.height = Math.max(0.2, Math.min(f.h, it.m.h)); }
      l.intensity = 6 * r.spillIntensity * glow;
    });
  }

  // ------------------------------------------------------------------ crowd (instanced, bounce in the vertex shader)
  crowdOriginNow(c) { return crowdOrigin(c, this.frontZ ?? 0, this.screenBounds); }
  buildCrowd(p) {
    const c = p.stage.crowd;
    const front = this.frontZ ?? 0, sb = this.screenBounds, fps = this.footprints || [];
    const cy = M.crowdLevel(p.stage);   // v1.60.1: the crowd's own height, else the venue floor
    const key = JSON.stringify([c, cy, Math.round(front * 10), sb && [sb.minX, sb.maxX, sb.minZ, sb.maxZ].map((x) => Math.round(x * 10)), c.avoid ? fps.map((f) => [f.tris.length, Math.round(f.x0 * 10), Math.round(f.z0 * 10), Math.round(f.x1 * 10), Math.round(f.z1 * 10)]) : 0]);
    if (key === this.crowdKey) { if (this.crowdMat) this.crowdMat.color.set(c.color); return; }
    this.crowdKey = key;
    this.crowdRoot.clear();
    if (!c.enabled) return;
    const area = Math.max(1, c.width * c.depth), count = Math.min(8000, Math.round(area * Math.max(0.05, c.density)));
    const step = Math.sqrt(area / count);
    const cols = Math.max(1, Math.round(c.width / step)), rows = Math.max(1, Math.ceil(count / cols));
    const rand = rng(c.seed || 7);
    const mat = this.crowdMat = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.85, metalness: 0 });
    const time = this.time;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = time;
      sh.uniforms.uBounce = { value: c.bounce ? 1 : 0 };
      sh.vertexShader = 'uniform float uTime; uniform float uBounce;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n float ph = float(gl_InstanceID) * 1.618;\n transformed.y += uBounce * max(0.0, sin(uTime * 7.5 + ph)) * 0.11;');
    };
    const geos = [personGeometry(false), personGeometry(true)];
    const meshes = geos.map((g) => new THREE.InstancedMesh(g, mat, count));
    const counts = [0, 0];
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
    // where the crowd stands: in front of the screens (default), centred between them (arena, U, in-the-round) or at a free position
    const { cx, z0 } = crowdOrigin(c, front, sb);
    const blocked = c.avoid !== false ? (x, z) => onScreen(fps, x, z, 0.35) : () => false;
    let placed = 0;
    for (let rr = 0; rr < rows && placed < count; rr++) for (let cc = 0; cc < cols && placed < count; cc++) {
      const x = cx - c.width / 2 + (cc + 0.5 + (rand() - 0.5) * 0.8) * (c.width / cols);
      const z = z0 + (rr + 0.5 + (rand() - 0.5) * 0.8) * (c.depth / rows);
      if (blocked(x, z)) { rand(); rand(); rand(); rand(); rand(); continue; }
      const hgt = c.height * (0.88 + rand() * 0.22);
      const k = rand() * 100 < c.arms ? 1 : 0;
      pos.set(x, cy, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI + (rand() - 0.5) * 0.9);   // facing the stage (−Z)
      sc.set(hgt * (0.95 + rand() * 0.1), hgt, hgt);
      m4.compose(pos, q, sc);
      meshes[k].setMatrixAt(counts[k]++, m4);
      placed++;
    }
    meshes.forEach((m, i) => { m.count = counts[i]; m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; this.crowdRoot.add(m); });
    this.crowdCount = placed;
  }

  // ------------------------------------------------------------------ frame
  render(now) {
    const s = this.s;
    this.time.value = now / 1000;
    if (this.bloomOn && this.composer) this.composer.render();
    else s.renderer3.render(s.scene, s.camera);
  }
  resize(w, h, dpr) {
    if (this.composer) { this.composer.setPixelRatio(dpr); this.composer.setSize(w, h); }
    if (this.reflector) {
      const q = QUALITY[this.qKey] || QUALITY.normal;
      const k = q.refl / Math.max(w, h);
      this.reflector.getRenderTarget().setSize(Math.round(w * k), Math.round(h * k));
    }
  }
  dpr() { return Math.min(window.devicePixelRatio || 1, (QUALITY[this.qKey] || QUALITY.normal).dpr); }
}

/** Centre, average normal and extent of a geometry (local space). */
function geoFrame(g) {
  g.computeBoundingBox();
  const c = g.boundingBox.getCenter(new THREE.Vector3());
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const N = g.getAttribute('normal');
  const n = new THREE.Vector3();
  for (let i = 0; i < N.count; i++) n.x += N.getX(i), n.y += N.getY(i), n.z += N.getZ(i);
  if (n.lengthSq() < 1e-9) n.set(0, 0, 1);
  n.normalize();
  const sz = g.boundingBox.getSize(new THREE.Vector3());
  const w = Math.max(Math.hypot(sz.x, sz.z), 0.2), h = Math.max(sz.y, 0.2);
  return { c, n, w, h };
}

/** Emitting frames of a screen geometry: one frame when it is (nearly) flat, else 2–6 segments binned by the face-normal angle
 *  along the direction where the normals spread most (horizontal curve → yaw, vertical curve → pitch). Object space. */
export function geoFrames(g) {
  const P = g.getAttribute('position'); if (!P) return [geoFrame(g)];
  const I = g.getIndex(), nTri = (I ? I.count : P.count) / 3;
  if (nTri < 4) return [geoFrame(g)];
  const vi = (k) => (I ? I.getX(k) : k);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const tris = []; const n0 = new THREE.Vector3();
  const N = g.getAttribute('normal');
  for (let t = 0; t < nTri; t++) {
    const i0 = vi(3 * t), i1 = vi(3 * t + 1), i2 = vi(3 * t + 2);
    a.fromBufferAttribute(P, i0); b.fromBufferAttribute(P, i1); c.fromBufferAttribute(P, i2);
    const fn = e1.subVectors(b, a).cross(e2.subVectors(c, a)).clone();
    const ar = fn.length() / 2; if (ar < 1e-9) continue;
    fn.normalize();
    if (N) { const vn = new THREE.Vector3().fromBufferAttribute(N, i0); if (vn.dot(fn) < 0) fn.negate(); }   // face the way the shading normals do
    tris.push({ ar, fn, c: new THREE.Vector3().addVectors(a, b).add(c).multiplyScalar(1 / 3), v: [a.clone(), b.clone(), c.clone()] });
    n0.addScaledVector(fn, ar);
  }
  if (tris.length < 4 || n0.lengthSq() < 1e-12) return [geoFrame(g)];
  n0.normalize();
  const up = new THREE.Vector3(0, 1, 0); if (Math.abs(up.dot(n0)) > 0.95) up.set(0, 0, 1);
  up.addScaledVector(n0, -up.dot(n0)).normalize();
  const tg = new THREE.Vector3().crossVectors(up, n0).normalize();
  let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
  for (const T of tris) { T.ya = Math.atan2(T.fn.dot(tg), T.fn.dot(n0)); T.pa = Math.atan2(T.fn.dot(up), T.fn.dot(n0)); minA = Math.min(minA, T.ya); maxA = Math.max(maxA, T.ya); minB = Math.min(minB, T.pa); maxB = Math.max(maxB, T.pa); }
  const yaw = maxA - minA >= maxB - minB, lo = yaw ? minA : minB, spread = yaw ? maxA - minA : maxB - minB;
  if (spread < 0.15) return [geoFrame(g)];                       // < ~9°: flat enough
  const K = Math.max(2, Math.min(6, Math.ceil(spread / 0.35)));    // ≈ 20° per segment
  const bins = Array.from({ length: K }, () => []);
  for (const T of tris) bins[Math.min(K - 1, Math.floor(((yaw ? T.ya : T.pa) - lo) / spread * K))].push(T);
  const out = [];
  for (const bin of bins) {
    if (!bin.length) continue;
    const cc = new THREE.Vector3(), nn = new THREE.Vector3(); let A = 0;
    for (const T of bin) { cc.addScaledVector(T.c, T.ar); nn.addScaledVector(T.fn, T.ar); A += T.ar; }
    cc.multiplyScalar(1 / A); nn.normalize();
    const u = up.clone().addScaledVector(nn, -up.dot(nn)).normalize(), t = new THREE.Vector3().crossVectors(u, nn).normalize();
    let t0 = Infinity, t1 = -Infinity, u0 = Infinity, u1 = -Infinity;
    for (const T of bin) for (const v of T.v) { const d = v.clone().sub(cc); const x = d.dot(t), y = d.dot(u); t0 = Math.min(t0, x); t1 = Math.max(t1, x); u0 = Math.min(u0, y); u1 = Math.max(u1, y); }
    cc.addScaledVector(t, (t0 + t1) / 2).addScaledVector(u, (u0 + u1) / 2);   // centre of the segment's extent
    out.push({ c: cc, n: nn, w: Math.max(t1 - t0, 0.2), h: Math.max(u1 - u0, 0.2), seg: true });
  }
  return out.length ? out : [geoFrame(g)];
}

/** Crowd rectangle origin: centre X and the Z of its back-to-stage edge. */
export function crowdOrigin(c, front, sb) {
  const a = c.anchor || 'front';
  if (a === 'center' && sb) return { cx: (sb.minX + sb.maxX) / 2 + (+c.x || 0), z0: (sb.minZ + sb.maxZ) / 2 + (+c.z || 0) - c.depth / 2 };
  if (a === 'free') return { cx: +c.x || 0, z0: (+c.z || 0) - c.depth / 2 };
  return { cx: +c.x || 0, z0: front + (+c.dist || 0) };
}
/** True when (x, z) lies on a screen footprint (within margin m). */
export function onScreen(fps, x, z, m) {
  for (const f of fps) {
    if (x < f.x0 - m || x > f.x1 + m || z < f.z0 - m || z > f.z1 + m) continue;
    const t = f.tris;
    for (let i = 0; i < t.length; i += 6) if (triDist(x, z, t[i], t[i + 1], t[i + 2], t[i + 3], t[i + 4], t[i + 5]) <= m) return true;
  }
  return false;
}
function segDist(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  const u = l > 1e-12 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l)) : 0;
  return Math.hypot(px - ax - u * dx, pz - az - u * dz);
}
function triDist(px, pz, ax, az, bx, bz, cx, cz) {
  const d1 = (px - bx) * (az - bz) - (ax - bx) * (pz - bz), d2 = (px - cx) * (bz - cz) - (bx - cx) * (pz - cz), d3 = (px - ax) * (cz - az) - (cx - ax) * (pz - az);
  const area = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az));
  if (area > 1e-9 && !(((d1 < 0) || (d2 < 0) || (d3 < 0)) && ((d1 > 0) || (d2 > 0) || (d3 > 0)))) return 0;
  return Math.min(segDist(px, pz, ax, az, bx, bz), segDist(px, pz, bx, bz, cx, cz), segDist(px, pz, cx, cz, ax, az));
}
