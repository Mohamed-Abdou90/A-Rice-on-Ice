/* sw.js : permet d'installer le jeu et d'y jouer sans connexion.
   Réseau d'abord (on reçoit toujours la dernière version), copie locale si hors ligne. */
const CACHE = 'race-on-ice-v1';
const CORE = ['./', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon.svg', 'fonts/anton.woff', 'fonts/dmsans.woff', 'media/guide.jpg',
  ...['config', 'screen', 'text', 'track', 'audio', 'people', 'nature', 'sim', 'render', 'net', 'voice', 'account', 'guide', 'main'].map(n => `src/${n}.js`)];
self.addEventListener('install', e => {
  // fichier par fichier : un fichier absent (account.js dans l'édition concours) ne bloque pas les autres
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || r.headers.has('range')) return; // vidéo, serveur de jeu : réseau seulement
  e.respondWith(fetch(r).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(r, copy)); }
    return res;
  }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
