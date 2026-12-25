const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.hidden = false; this.attributes = {}; this.textContent = ''; }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(child) { this.children.push(child); }
  prepend(child) { this.children.unshift(child); }
  replaceChildren() { this.children = []; }
  addEventListener(name, callback) { this[name] = callback; }
}
const container = new Element('main');
const language = new Element('button');
let tick;
let response = { ok: true, status: 200, json: async () => ({ data: { alerts: [] } }) };
const context = {
  document: {
    documentElement: { lang: 'fr' },
    querySelector: selector => selector === '.dashboard-content' ? container : selector === '#langButton' ? language : null,
    createElement: tag => new Element(tag)
  },
  fetch: async () => response,
  setInterval: fn => { tick = fn; },
  requestAnimationFrame: fn => fn(),
  encodeURIComponent
};
vm.runInNewContext(fs.readFileSync('public/assets/js/incident-alerts.js', 'utf8'), context);
const flush = () => new Promise(resolve => setImmediate(resolve));
(async () => {
  await flush();
  const panel = container.children[0];
  assert.equal(panel.hidden, true);
  response = { ok: true, status: 200, json: async () => ({ data: { alerts: [{ guest_request_id: 42, room_number: '<123>', incident_type: 'Plomberie', technician_name: 'Test' }] } }) };
  await tick();
  assert.equal(panel.hidden, false);
  const link = panel.children[1].children[0].children[0];
  assert.equal(link.href, 'dashboard.html?guest_request=42');
  assert.match(link.textContent, /<123>/);
  assert.equal(link.children.length, 0);
  context.document.documentElement.lang = 'ar';
  language.click();
  assert.match(panel.children[0].textContent, /تدخلات/);
  response = { ok: false, status: 503 };
  await tick();
  assert.match(panel.children[1].textContent, /تعذر/);
  response = { ok: true, status: 200, json: async () => ({ data: { alerts: [] } }) };
  await tick();
  assert.equal(panel.hidden, true);
  console.log('Passed: active alerts, safe text, language, connection failure and confirmation refresh.');
})().catch(error => { console.error(error); process.exitCode = 1; });
