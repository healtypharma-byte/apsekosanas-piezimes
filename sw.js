// Saglabā lietotnes failus ierīcē, lai tā atvērtos arī bez interneta.
const CACHE = 'apsekosana-v2';
const FILES = ['./', 'index.html', 'css/style.css', 'icon.svg', 'manifest.webmanifest',
  'js/app.js', 'js/db.js', 'js/template.js', 'js/photos.js', 'js/report.js', 'js/docx.js', 'js/pdf.js',
  'js/zip.js', 'js/folders.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Vispirms tīkls (lai redzētu jaunāko versiju), bez tīkla – saglabātā kopija.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }) // lai nesajauktos vecas un jaunas versijas faili
    .then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
