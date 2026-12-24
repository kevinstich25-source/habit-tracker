// Haelt die App im Geraet vor, damit sie ohne Netz startet.
// Die Seite selbst kommt bevorzugt frisch aus dem Netz, damit neue Versionen ankommen; ohne Netz aus dem Vorrat.
const CACHE = 'habit-tracker-5c8a695d23';
const SHELL = ['./', 'index.html', 'app.js', 'seed.js', 'boot.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (new URL(request.url).pathname.endsWith('/version.json')) return; // immer frisch aus dem Netz, nie aus dem Vorrat
  const keep = (response) => {
    if (response.ok || response.type === 'opaque') caches.open(CACHE).then((c) => c.put(request, response.clone()));
    return response;
  };
  if (request.mode === 'navigate' || request.destination === 'script') {
    event.respondWith(fetch(request).then(keep).catch(() => caches.match(request).then((hit) => hit ?? caches.match('index.html'))));
    return;
  }
  // Schriften, Symbole und anderes: erst der Vorrat, sonst das Netz.
  event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then(keep)));
});
