/* Offline-Speicher für Standards & Wechsel.
   App und Daten: zuerst Netz, ohne Netz der zuletzt geladene Stand.
   Bilder, Icons, Schriften: aus dem Speicher, im Hintergrund aktualisiert. */
const C = 'sw-offline-v2';
const CORE = ['./', 'index.html', 'app.enc', 'd.enc', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-32.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(C).then(c => Promise.all(CORE.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== C && !k.startsWith('sw-briefing')).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const NETFIRST = /\/(index\.html|app\.enc|d\.enc|version\.json|play\.html)?$/;
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  const same = u.origin === self.location.origin;
  if (!same && !FONTS.test(r.url)) return;          // GitHub, Videos usw. nie anfassen
  if (same && u.pathname.startsWith('/lists/')) return;
  const key = same ? u.origin + u.pathname : r.url;   // ?v= / ?t= ignorieren

  if (same && NETFIRST.test(u.pathname)) {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(C).then(c => c.put(key, cp)); }
      return res;
    }).catch(() => caches.match(key).then(m => m || (r.mode === 'navigate' ? caches.match(u.origin + '/') : Response.error()))));
    return;
  }
  e.respondWith(caches.match(key).then(m => {
    const net = fetch(r).then(res => {
      if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(C).then(c => c.put(key, cp)); }
      return res;
    }).catch(() => m || Response.error());
    return m || net;
  }));
});
