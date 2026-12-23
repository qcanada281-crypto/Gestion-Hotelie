const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const handlers = {};
const deleted = [];
const offlineUrl = 'https://example.test/hotel/public/offline.html';
const offlineResponse = { page: 'offline' };
const cache = { add: async url => assert.equal(url, offlineUrl), match: async url => url === offlineUrl ? offlineResponse : undefined };
let network = async () => ({ page: 'network' });
const context = {
  URL, Response, Promise,
  self: {
    location: { origin: 'https://example.test' },
    registration: { scope: 'https://example.test/hotel/public/' },
    addEventListener: (name, fn) => { handlers[name] = fn; },
    skipWaiting: async () => {}, clients: { claim: async () => {} }
  },
  caches: {
    open: async () => cache,
    keys: async () => ['mia-hotels-shell-v8', 'mia-hotels-shell-v9', 'other-application'],
    delete: async key => { deleted.push(key); }
  },
  fetch: (...args) => network(...args)
};
vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), context);

async function lifecycle(name) {
  let promise;
  handlers[name]({ waitUntil: value => { promise = value; } });
  await promise;
}
function dispatch(url, mode = 'navigate', method = 'GET') {
  let response;
  handlers.fetch({ request: { url, mode, method }, respondWith: value => { response = value; } });
  return response;
}
(async () => {
  await lifecycle('install');
  await lifecycle('activate');
  assert.deepEqual(deleted, ['mia-hotels-shell-v8']);
  assert.equal((await dispatch('https://example.test/hotel/public/home.html')).page, 'network');
  network = async () => { throw new Error('offline'); };
  assert.equal(await dispatch('https://example.test/hotel/public/home.html'), offlineResponse);
  assert.equal(dispatch('https://example.test/hotel/public/api/mia_media.php'), undefined);
  assert.equal(dispatch('https://example.test/hotel/public/uploads/private.jpg'), undefined);
  assert.equal(dispatch('https://example.test/hotel/public/assets/app.js', 'cors'), undefined);
  assert.equal(dispatch('https://other.test/'), undefined);
  assert.equal(dispatch('https://example.test/hotel/public/home.html', 'navigate', 'POST'), undefined);
  console.log('Service worker: offline fallback, network-only data and scoped cache cleanup passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
