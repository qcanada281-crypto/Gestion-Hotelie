'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const nodes = new Map(), handlers = {};
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {
    textContent: '', innerHTML: '', value: '', disabled: false, hidden: false,
    dataset: {}, attributes: {}, scrollTop: 0, scrollHeight: 0, clientHeight: 0, open: false,
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    addEventListener(name, callback) { handlers[`${id}:${name}`] = callback; },
    querySelectorAll() { return []; }, showModal() { this.open = true; }, close() { this.open = false; }
  });
  return nodes.get(id);
}
const document = {
  documentElement: {}, hidden: true, hasFocus: () => true,
  querySelector: selector => node(selector.slice(1)),
  addEventListener(name, callback) { handlers[`document:${name}`] = callback; }
};
const hosted = process.argv.includes('--hosted');
const window = { location: { search: '', hostname: hosted ? 'example.com' : 'localhost' }, addEventListener(name, callback) { handlers[`window:${name}`] = callback; } };
const localStorage = { getItem() { return null; }, setItem() {} };
const conversation = { id: 11, guest_request_id: 5, incident_type: 'Plomberie', room_number: '101', technician_name: 'Même Nom', assigned_user_id: 2, assigned_by_name: 'Admin', assigned_by_admin_profile: 'principal', description: 'Incident' };
const msg = (id, body) => ({ id, sender_user_id: 2, sender_name: 'Même Nom', sender_kind: 'technician', body, created_at: 'now' });
let messages = [msg(10, 'New 10'), msg(11, 'New 11')], readCursor = 5, timer;
const readPosts = [];
const response = data => ({ ok: true, status: 200, json: async () => data });
async function fetch(url, options = {}) {
  if (url.includes('mia_auth.php')) return response({ user: { id: 1, name: 'Admin', role: 'super_admin', admin_profile: 'principal' }, csrf: 'token' });
  assert.equal(options.headers.get('X-MIA-Expected-User'), '1');
  if (hosted) assert.match(url, /^api\/mia_guest_assignment\.php\?resource=messages(&|$)/);
  if (options.method === 'POST') {
    const body = JSON.parse(options.body);
    assert.equal(body.action, 'mark_read');
    readPosts.push(body);
    readCursor = Math.max(readCursor, body.last_message_id);
    return response({ success: true });
  }
  if (url.includes('action=profile')) return response({ data: { user_id: 1, conversation_id: 11, profile: { id: 2, name: 'Même Nom', email: 'first@example.test', phone: '123', city: 'Casa', specialty: 'Plomberie', status: 'active', establishment_name: 'MIA', has_photo: 0 } } });
  if (url.includes('before_id=')) return response({ data: { user_id: 1, conversation, messages: [msg(8, 'Old 8'), msg(9, 'Old 9')], has_more: false, read_cursor: readCursor } });
  if (/[?&]id=/.test(url)) return response({ data: { user_id: 1, conversation, messages, has_more: true, read_cursor: readCursor } });
  const unread = messages.filter(m => m.id > readCursor).length;
  return response({ data: { user_id: 1, conversations: [{ ...conversation, unread_count: unread }], total_unread: unread } });
}
const flush = () => new Promise(resolve => setImmediate(resolve));

(async () => {
  vm.runInNewContext(fs.readFileSync('public/assets/js/messages.js', 'utf8'), {
    document, window, localStorage, fetch, Headers, URLSearchParams, AbortController, setTimeout, clearTimeout,
    setInterval(fn) { timer = fn; }, encodeURIComponent
  });
  await flush();
  assert.equal(node('unreadSummary').hidden, false);
  assert.match(node('list').innerHTML, /conversation-unread/);
  handlers['list:click']({ target: { closest: () => ({ dataset: { id: '11' } }) } });
  await flush();
  assert.equal(readPosts.length, 0, 'A background conversation must remain unread');
  assert.equal(node('viewProfile').hidden, false);
  assert.equal(node('loadOlder').hidden, false);
  await handlers['viewProfile:click']();
  assert.equal(node('profileName').textContent, 'Même Nom');
  assert.match(node('profileNumber').textContent, /2/);
  assert.match(node('profileDetails').innerHTML, /first@example\.test/);
  handlers['profileClose:click']();
  document.hidden = false;
  handlers['document:visibilitychange']();
  await flush(); await flush();
  assert.equal(readPosts.length, 1);
  assert.deepEqual(readPosts[0], { id: 11, action: 'mark_read', last_message_id: 11 });
  assert.equal(node('unreadSummary').hidden, true);
  await handlers['loadOlder:click']();
  assert.equal(node('loadOlder').hidden, true);
  assert.ok(node('messages').innerHTML.indexOf('Old 8') < node('messages').innerHTML.indexOf('New 10'));

  const box = node('messages');
  box.scrollHeight = 1000; box.clientHeight = 200; box.scrollTop = 100;
  messages = [msg(10, 'New 10'), msg(11, 'New 11'), msg(12, 'New 12')];
  if (hosted) {
    assert.equal(timer, undefined);
    await handlers['refreshMessages:click']();
  } else timer();
  await flush(); await flush();
  assert.equal(readPosts.length, 1, 'Do not mark newly received messages while scrolled away');
  box.scrollTop = 800;
  handlers['messages:scroll'](); await flush(); await flush();
  assert.equal(readPosts.length, 2);
  assert.equal(readPosts[1].last_message_id, 12);
  console.log('Passed: unread badges, visible read state, older history, scoped profile and scroll behavior.');
})().catch(error => { console.error(error); process.exitCode = 1; });
