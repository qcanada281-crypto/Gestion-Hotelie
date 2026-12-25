const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.attributes = {}; this.hidden = false; this.textContent = ''; }
  setAttribute(name, value) { this.attributes[name] = value; }
  append(...items) { this.children.push(...items); }
  addEventListener(name, fn) { this[name] = fn; }
  querySelector(tag) {
    for (const child of this.children) { if (child.tag === tag) return child; const match = child.querySelector(tag); if (match) return match; }
    return null;
  }
}
const body = new Element('body');
const documentEvents = {};
const windowEvents = {};
let interval;
let delayed;
const document = { body, hidden: false, createElement: tag => new Element(tag), addEventListener: (name, fn) => { documentEvents[name] = fn; } };
const window = { addEventListener: (name, fn) => { windowEvents[name] = fn; } };
const context = { document, window, console, encodeURIComponent,
  setInterval: (fn, ms) => { assert.equal(ms, 3000); interval = fn; },
  setTimeout: fn => { delayed = fn; return 1; }, clearTimeout() {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync('public/assets/js/guest-notification-toast.js', 'utf8'), context);
vm.runInContext(fs.readFileSync('public/assets/js/guest-notification-poller.js', 'utf8'), context);

(async () => {
  window.showGuestNotificationToast([{id: 5, room_number: '<script>', incident_type: 'Plomberie'}], 'fr');
  const toast = body.children[0];
  assert.equal(toast.hidden, false);
  assert.equal(toast.querySelector('a').href, 'dashboard.html?guest_request=5');
  assert.equal(toast.querySelector('span').textContent, 'Chambre <script> · Plomberie');
  assert.equal(toast.querySelector('span').children.length, 0);
  window.showGuestNotificationToast([{id: 5, room_number: '10', incident_type: 'Eau'}], 'ar');
  assert.match(toast.querySelector('strong').textContent, /بلاغ/);
  delayed();
  assert.equal(toast.hidden, true);

  let concurrent = 0, maxConcurrent = 0, calls = 0, unblock;
  const load = async () => {
    calls++; concurrent++; maxConcurrent = Math.max(maxConcurrent, concurrent);
    if (calls === 1) await new Promise(resolve => { unblock = resolve; });
    concurrent--;
  };
  const refresh = window.createGuestNotificationPoller(load);
  const first = refresh();
  interval();
  windowEvents.online();
  unblock();
  await first;
  assert.equal(calls, 2, 'overlapping requests should be coalesced');
  assert.equal(maxConcurrent, 1, 'requests must never overlap');
  documentEvents.visibilitychange();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls, 3, 'returning to the page should refresh');
  console.log('Passed: safe live toast, serialized refresh, reconnect and visibility.');
})().catch(error => { console.error(error); process.exitCode = 1; });
