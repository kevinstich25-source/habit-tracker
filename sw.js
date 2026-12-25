// Haelt die App im Geraet vor, damit sie ohne Netz startet.
// Die Seite selbst kommt bevorzugt frisch aus dem Netz, damit neue Versionen ankommen; ohne Netz aus dem Vorrat.
const OWN = 'habit-tracker-';
const CACHE = 'habit-tracker-fff5e2a29d';
// Übungsbilder: werden nach dem Start im Hintergrund vorgehalten; fehlt eines, startet die App trotzdem.
const IMAGES = ["img/arnold-press.webp","img/ausfallschritte.webp","img/bankdruecken.webp","img/bizeps-curls.webp","img/bulgarian-split-squats.webp","img/cardio-crosstrainer.webp","img/cardio-laufband-gehen.webp","img/cardio-radfahren.webp","img/cardio-rudern.webp","img/crunch-gewicht.webp","img/crunches.webp","img/curls-liegend.webp","img/enges-bankdruecken.webp","img/farmers-walk.webp","img/fliegende.webp","img/frontheben.webp","img/goblet-squats.webp","img/hammer-curls.webp","img/hip-thrust.webp","img/kickbacks.webp","img/kniebeugen-koerpergewicht.webp","img/kniebeugen-kurzhanteln.webp","img/konzentrations-curls.webp","img/liegestuetze.webp","img/reverse-flys.webp","img/rudern-einarmig.webp","img/rudern-schraegbank.webp","img/rudern-vorgebeugt.webp","img/rumaenisches-kreuzheben.webp","img/russian-twist.webp","img/schraegbank-curls.webp","img/schraegbank-fliegende.webp","img/schraegbankdruecken.webp","img/schulterdruecken.webp","img/seitbeugen.webp","img/seitheben.webp","img/shrugs.webp","img/split-squats.webp","img/step-ups.webp","img/stirndruecken.webp","img/trizeps-ueber-kopf.webp","img/ueberzuege.webp","img/wadenheben.webp"];
// Beim Server nachfragen statt eine vielleicht veraltete Kopie des Browsers zu nehmen.
const fresh = (path) => new Request(path, { cache: 'no-cache' });
const SHELL = ['./', 'index.html', 'app.js', 'seed.js', 'boot.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];

// Wartet höchstens WAIT_MS auf das Netz. Bei schlechtem Empfang startet die App dann aus dem Vorrat,
// statt minutenlang auf eine Antwort zu warten; eine hängende Schrift hält den Start nicht auf.
const WAIT_MS = 6000;
function patient(request) {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), WAIT_MS);
  return fetch(request, { signal: stop.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map(fresh)).then(() => { Promise.allSettled(IMAGES.map((path) => c.add(path))); })).then(() => self.skipWaiting()));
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
  // Die Antwort geht an die Seite, eine Kopie in den Vorrat. waitUntil hält den Helfer wach, bis die Kopie abgelegt ist:
  // Wird er vorher beendet (etwa weil gerade eine neue Fassung übernimmt), bliebe die Antwort an die Seite sonst stecken.
  const keep = (response) => {
    if (response.ok || response.type === 'opaque') event.waitUntil(caches.open(CACHE).then((c) => c.put(request, response.clone())).catch(() => {}));
    return response;
  };
  if (request.mode === 'navigate' || request.destination === 'script') {
    // "no-cache": Der Browser fragt beim Server nach, statt eine eigene, vielleicht veraltete Kopie zu nehmen.
    // Sonst kann nach einem Update für einige Minuten noch die alte Fassung erscheinen.
    event.respondWith(patient(new Request(request, { cache: 'no-cache' })).then(keep).catch(() => caches.match(request).then((hit) => hit ?? caches.match('index.html'))));
    return;
  }
  // Schriften, Symbole und anderes: erst der Vorrat, sonst das Netz.
  event.respondWith(caches.match(request).then((hit) => hit ?? patient(request).then(keep)));
});
