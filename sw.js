// Service worker: deixa o app abrir offline (dados ficam no aparelho e sincronizam quando o servidor responder)
const CACHE = 'euronav-v11';
const ARQUIVOS = ['./', './index.html', './styles.css', './app.js', './assets.js', './manifest.webmanifest',
  './img/logo.png', './img/icon-192.png', './img/icon-512.png', './modelos/MODELO_RDO.xlsx'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.pathname.includes('/api/') || url.pathname.includes('/lam/') || url.pathname.includes('/importacao/') || url.pathname.endsWith('mapeamento.json')) return;
  if (url.origin !== location.origin && !url.hostname.includes('jsdelivr') && !url.hostname.includes('fonts.g')) return; // GitHub API etc. passam direto
  // rede primeiro, cache como reserva
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok && (url.origin === location.origin || url.hostname.includes('jsdelivr'))) {
        const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia));
      }
      return r;
    }).catch(() => caches.match(e.request))
  );
});
