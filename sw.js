// Réseau d'abord (toujours la dernière version), copie du téléphone si pas de connexion.
const CACHE = 'desiderata-coa-11';
const FILES = ['./', 'index.html', 'style.css', 'logic.js', 'team.js', 'app.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png', 'qr.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('desiderata-coa-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put(e.request, k)); } return r; }).catch(() => caches.open(CACHE).then(c => c.match(e.request, { ignoreSearch: true }))));
});
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) { /* message vide */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Desiderata COA', { body: d.body || 'Le tableau a changé.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'tour', renotify: true }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { const p = l.find(c => c.url.startsWith(self.registration.scope)); return p ? p.focus() : self.clients.openWindow('./'); }));
});
