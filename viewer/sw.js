// Offline cache of the viewer shell: the app opens without network once visited (projects live in IndexedDB).
const CACHE = 'p2pv-0.9.34';
const SHELL = ['./', 'index.html', 'viewer.css', 'viewer.js', 'tools.js', 'dbsync.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'js/model.js', 'js/render.js', 'js/export.js', 'js/stage3d.js', 'js/stagefx.js', 'js/projview.js', 'js/meshmap.js', 'js/projectors.js', 'js/projlib.js', 'js/panels.js', 'js/dbsheet.js', 'js/share.js', 'js/geometry.js', 'js/modelwizard.js', 'js/glbedit.js', 'js/pickbvh.js', 'js/modelproxy.js', 'vendor/three/three.module.js', 'vendor/mp4-muxer.mjs', 'fonts/geist-latin-wght-normal.woff2', 'fonts/geist-latin-ext-wght-normal.woff2', 'assets/logo-256.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // network first (fresh version when online), cache when offline
  // 0.9.33: same-origin files bypass the browser's HTTP cache (GitHub Pages keeps them 10 min): a new Viewer shows at once
  const same = new URL(e.request.url).origin === location.origin, req = same ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(e.request);
  e.respondWith(req.then((r) => { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
