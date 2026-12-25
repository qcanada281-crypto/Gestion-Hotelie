const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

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
vm.runInNewContext(fs.readFileSync('public/assets/js/guest-assignment.js', 'utf8'), context);
(async () => {
  await tick();
  assert.equal(status.textContent, 'Mission confirmée par le technicien');
  context.document.documentElement.dir = 'rtl';
  await tick();
  assert.equal(status.textContent, 'أكد التقني استلام المهمة');
  dialog.open = false;
  await tick();
  assert.equal(calls, 2);
  console.log('Passed: manager confirmation status refresh in French and Arabic.');
})().catch(error => { console.error(error); process.exitCode = 1; });
