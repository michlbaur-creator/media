/* Service Worker für Media Mibaso
   --------------------------------
   • SHELL_CACHE (versioniert): Seiten, CSS/JS, Icons. Wird bei jeder neuen
     Version neu geladen, damit Änderungen sofort durchschlagen.
   • Strategie: Seiten „zuerst Netz, sonst Cache" (immer aktuell, aber offline
     verfügbar). Icons/Bilder „zuerst Cache".

   WICHTIG: Bei inhaltlichen Änderungen die SHELL-Version unten erhöhen
   (z. B. media-shell-v1 → v2). Genau das löst bei den Nutzern das
   „Neue Version verfügbar"-Banner aus.
*/

const SHELL_CACHE = 'media-shell-v24';
const MEDIA_CACHE = 'media-media-v1';

const CORE = [
  './',
  './index.html',
  './quizze/internet-grundlagen.html',
  './quizze/sicherheit.html',
  './quizze/ki-und-sprachmodelle.html',
  './quizze/whatsapp.html',
  './umfrage/',
  './umfrage/index.html',
  './einstieg-handy/',
  './einstieg-handy/index.html',
  './einstieg-ki/',
  './einstieg-ki/index.html',
  './einstieg-ordnung/',
  './einstieg-ordnung/index.html',
  './kurse/',
  './kurse/index.html',
  './videos/nachlass/',
  './videos/nachlass/index.html',
  './impressum/',
  './impressum/index.html',
  './manifest.webmanifest',
  './assets/app.js',
  './assets/icon.svg'
];

function istMedia(url) {
  return /\.(png|jpg|jpeg|svg|webp)$/i.test(url.pathname);
}

// Installation: Kern-Hülle ablegen (einzeln, damit ein Fehler nicht alles kippt)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(CORE.map((u) => cache.add(u)))
    )
  );
});

// Aktivierung: alte Caches löschen
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== SHELL_CACHE && k !== MEDIA_CACHE)
            .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

// Nachricht von der Seite: sofort aktualisieren
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Abruf-Strategie
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // externe PDFs (mibaso.de) nicht abfangen
  if (/\.(mp4|webm|m4v)$/i.test(url.pathname)) return; // Videos direkt vom Server (Spulen, kein Riesen-Cache)

  // Icons/Bilder: zuerst Cache
  if (istMedia(url)) {
    event.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(req).then((treffer) =>
          treffer || fetch(req).then((res) => {
            if (res && res.status === 200) cache.put(req, res.clone());
            return res;
          }).catch(() => treffer)
        )
      )
    );
    return;
  }

  // Seiten/Daten: zuerst Netz (frisch), sonst Cache, sonst Startseite.
  // cache:'no-cache' fragt immer beim Server nach – sonst liefert der
  // Browser-Zwischenspeicher bis zu 10 Minuten lang die alte Seite.
  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});
