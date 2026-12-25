// Haelt die App im Geraet vor, damit sie ohne Netz startet.
// Die Seite selbst kommt bevorzugt frisch aus dem Netz, damit neue Versionen ankommen; ohne Netz aus dem Vorrat.
const OWN = 'habit-tracker-';
const CACHE = 'habit-tracker-d92b96ee16';
// Übungsbilder: werden nach dem Start im Hintergrund vorgehalten; fehlt eines, startet die App trotzdem.
const IMAGES = ["img/arnold-press.webp","img/ausfallschritte.webp","img/bankdruecken.webp","img/bizeps-curls.webp","img/bulgarian-split-squats.webp","img/cardio-crosstrainer.webp","img/cardio-laufband-gehen.webp","img/cardio-radfahren.webp","img/cardio-rudern.webp","img/crunch-gewicht.webp","img/crunches.webp","img/curls-liegend.webp","img/enges-bankdruecken.webp","img/farmers-walk.webp","img/fliegende.webp","img/frontheben.webp","img/goblet-squats.webp","img/hammer-curls.webp","img/hip-thrust.webp","img/kickbacks.webp","img/kniebeugen-koerpergewicht.webp","img/kniebeugen-kurzhanteln.webp","img/konzentrations-curls.webp","img/liegestuetze.webp","img/reverse-flys.webp","img/rudern-einarmig.webp","img/rudern-schraegbank.webp","img/rudern-vorgebeugt.webp","img/rumaenisches-kreuzheben.webp","img/russian-twist.webp","img/schraegbank-curls.webp","img/schraegbank-fliegende.webp","img/schraegbankdruecken.webp","img/schulterdruecken.webp","img/seitbeugen.webp","img/seitheben.webp","img/shrugs.webp","img/split-squats.webp","img/step-ups.webp","img/stirndruecken.webp","img/trizeps-ueber-kopf.webp","img/ueberzuege.webp","img/wadenheben.webp"];
const SHELL = ['./', 'index.html', 'app.js', 'seed.js', 'boot.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL).then(() => { Promise.allSettled(IMAGES.map((path) => c.add(path))); })).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    // Nur eigene alte Vorräte löschen. Unter derselben Adresse liegen andere Apps (Vorrats-App), deren Vorräte bleiben.
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(OWN) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Fremde Server (Garmin) gehen den Vorrat nichts an: Ihre Antworten werden nie aufgehoben. Ausnahme: die Schriften.
  if (url.origin !== self.location.origin && !/(^|\.)fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) return;
  if (url.pathname.endsWith('/version.json')) return; // immer frisch aus dem Netz, nie aus dem Vorrat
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
