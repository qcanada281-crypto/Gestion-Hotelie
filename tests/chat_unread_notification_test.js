'use strict';
const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');
const flush = () => new Promise(resolve => setImmediate(resolve));

function setup(employee = false) {
  const handlers = {}, nodes = {}, calls = [], timeouts = [];
  const link = { id: employee ? 'employeeMessagesLink' : 'messagesLink', children: [], attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    append(item) { this.children.push(item); },
    querySelector(selector) {
      if (selector === 'span:nth-child(2)') return this.inner;
      if (selector === '.chat-unread-badge') return [...this.children, ...this.inner.children].find(item => item.className === 'chat-unread-badge') || null;
      return null;
    }, inner: { children: [], append(item) { this.children.push(item); } }
  };
  const document = {
    documentElement: { lang: 'fr', dir: 'ltr' }, hidden: false,
    body: { append(item) { if (item.id) nodes[item.id] = item; } },
    querySelector(selector) { if (selector === '#messagesLink, #employeeMessagesLink') return link; if (selector === '#chatUnreadNotice') return nodes.chatUnreadNotice || null; return null; },
    createElement() { return { children: [], attributes: {}, hidden: false, setAttribute(name, value) { this.attributes[name] = value; }, append(item) { this.children.push(item); }, querySelector(selector) { return selector === 'a' ? this.children[0] : null; } }; },
    addEventListener(name, callback) { handlers[`document:${name}`] = callback; }
  };
  const window = { addEventListener(name, callback) { handlers[`window:${name}`] = callback; } };
  let summary = { unread_count: 0, latest_unread_id: 0, user_id: 7 }, timer;
  async function fetch(url, options = {}) {
    calls.push(url);
    if (url.includes('mia_auth.php')) return { ok: true, json: async () => ({ user: { id: 7 } }) };
    assert.equal(options.headers['X-MIA-Expected-User'], '7');
    return { ok: true, status: 200, json: async () => ({ data: { ...summary } }) };
  }
  useBrowser({
    document, window, fetch, MutationObserver: class { observe() {} disconnect() {} },
    setInterval(fn) { timer = fn; return 1; }, clearInterval() {},
    setTimeout(fn) { timeouts.push(fn); return timeouts.length; }, clearTimeout() {}
  });
  delete require.cache[require.resolve('../public/assets/js/chat-unread.js')];
  require('../public/assets/js/chat-unread.js');
  return { link, handlers, calls, nodes, tick: () => timer(), setSummary: value => { summary = { ...summary, ...value }; } };
}

(async () => {
  const admin = setup();
  await flush();
  const badge = admin.link.querySelector('.chat-unread-badge');
  assert.equal(badge.hidden, true);
  assert.equal(admin.nodes.chatUnreadNotice, undefined, 'Initial state must not generate a new-message toast');
  admin.setSummary({ unread_count: 1, latest_unread_id: 41 });
  await admin.tick();
  assert.equal(badge.hidden, false);
  assert.equal(badge.textContent, '1');
  assert.equal(admin.nodes.chatUnreadNotice.hidden, false);
  assert.match(admin.nodes.chatUnreadNotice.children[0].textContent, /Nouveau message/);
  admin.nodes.chatUnreadNotice.hidden = true;
  admin.setSummary({ unread_count: 1, latest_unread_id: 42 });
  await admin.tick();
  assert.equal(admin.nodes.chatUnreadNotice.hidden, false, 'A newer message should alert even when the count is unchanged');
  admin.handlers['window:storage']({ key: 'mia-session-revision' });
  assert.equal(badge.hidden, true);
  const before = admin.calls.length;
  await admin.tick();
  assert.equal(admin.calls.length, before, 'Changed sessions must stop polling');

  const employee = setup(true);
  await flush();
  employee.setSummary({ unread_count: 2, latest_unread_id: 20 });
  await employee.tick();
  assert.equal(employee.link.inner.children[0].textContent, '2', 'Employee badge must remain inside the visible mobile navigation label');
  console.log('Passed: unread badges, in-app notice, recipient session guard and employee navigation.');
})().catch(error => { console.error(error); process.exitCode = 1; });
