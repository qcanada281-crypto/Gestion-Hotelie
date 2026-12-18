const CACHE_NAME = 'mia-hotels-shell-v8';
const APP_SHELL = [
  './', './landing.html', './login.html', './index.html', './manifest.json',
  './assets/icon.svg', './assets/mia-app-icon-192.png', './assets/mia-app-icon-512.png', './assets/mia-app-icon-maskable-512.png',
  './assets/css/landing-polished.css?v=20261218', './assets/css/public-auth-refined.css?v=20261216', './assets/css/landing.css?v=20261212', './assets/css/app.css?v=20261212',
  './assets/js/landing.js?v=20261220', './assets/js/landing-refined.js?v=20261216', './assets/js/login-refined.js?v=20261216', './assets/js/admin-account-choice.js?v=1', './assets/js/app.js?v=20261212'
];

self.addEventListener('install', event => event.waitUntil(
  caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname.includes('/api/') || url.pathname.includes('/uploads/')) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match(event.request).then(match => match || caches.match('./landing.html'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(match => match || fetch(event.request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(event.request, response.clone()));
    return response;
  })));
});
