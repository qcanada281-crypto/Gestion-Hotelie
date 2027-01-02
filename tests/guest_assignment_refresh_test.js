const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');

let tick;
let calls = 0;
const dialog = { open: true };
const status = { textContent: 'En attente de confirmation du technicien' };
const section = {
  dataset: { assignmentRequest: '42' }, isConnected: true,
  closest: () => dialog,
  querySelector: selector => selector === '[data-confirmation-status]' ? status : null
};
const content = { querySelector: selector => selector.includes('[data-assignment-request]') ? section : null };
const context = {
  document: { documentElement: { dir: 'ltr' }, querySelector: selector => selector === '#detailContent' ? content : null },
  MutationObserver: class { observe() {} },
  setInterval: fn => { tick = fn; },
  fetch: async () => { calls++; return { ok: true, json: async () => ({ data: { assignment: { acknowledged_at: '2026-12-25 15:00:00' } } }) }; },
  encodeURIComponent
};
useBrowser(context);
delete require.cache[require.resolve('../public/assets/js/guest-assignment.js')];
require('../public/assets/js/guest-assignment.js');
(async () => {
  await tick();
  assert.equal(status.textContent, 'Mission confirmée par le technicien');
  context.document.documentElement.dir = 'rtl';
  await tick();
  assert.equal(status.textContent, 'أكد التقني استلام المهمة');
  dialog.open = false;
  await tick();
  assert.equal(calls, 2);
  let observer;
  const created = { dataset: {}, isConnected: true, innerHTML: '' };
  const detail = { querySelector: () => null, append() {} };
  const testContent = { querySelector: selector => selector.includes('.guest-request-detail') ? detail : null };
  const linkContext = {
    document: {
      documentElement: { dir: 'ltr' },
      querySelector: selector => selector === '#detailContent' ? testContent : selector === '#detailNumber' ? { textContent: 'URG-000007' } : null,
      createElement: () => created
    },
    MutationObserver: class { constructor(fn) { observer = fn; } observe() {} },
    setInterval() {}, encodeURIComponent,
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ data: { assignment: { id: 42, name: 'Tech', specialty: 'Plomberie' } } }) })
  };
  useBrowser(linkContext);
  delete require.cache[require.resolve('../public/assets/js/guest-assignment.js')];
  require('../public/assets/js/guest-assignment.js');
  observer();
  await new Promise(resolve => setImmediate(resolve));
  assert.match(created.innerHTML, /href="messages\.html\?conversation=42"/, 'The assignment must open its own conversation');
  console.log('Passed: manager confirmation status refresh in French and Arabic.');
})().catch(error => { console.error(error); process.exitCode = 1; });
