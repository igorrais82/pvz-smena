/* Офлайн-кэш браузерной версии «ПВЗ: Смена».
   Регистрируется только по https (GitHub Pages), поэтому file:// и APK
   работают без service worker. При выпуске новой версии меняйте CACHE. */
const CACHE = 'pvz-smena-2.6.0';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './icon-256.png',
  './icon-512.png',
  './icon-1024.png',
  './src/core.js',
  './src/music.js',
  './src/pay.js',
  './src/art.js',
  './src/systems.js',
  './src/talks.js',
  './src/cast.js',
  './src/serve.js',
  './src/boxes.js',
  './src/apps.js',
  './src/scenes.js',
  './src/main.js',
  './audio/menu.js',
  './audio/morning.js',
  './audio/day.js',
  './audio/evening.js',
  './audio/mafia.js',
  './audio/lofi.js',
  './audio/night.js',
  './audio/jazz.js',
  './audio/chip.js',
  './audio/classic.js'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (key) { return key !== CACHE; })
          .map(function (key) { return caches.delete(key); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;
  event.respondWith(
    caches.match(request).then(function (hit) {
      if (hit) return hit;
      return fetch(request).then(function (response) {
        if (response && response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match('./index.html');
      });
    })
  );
});
