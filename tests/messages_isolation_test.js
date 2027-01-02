'use strict';

const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');

const handlers = {};
const nodes = new Map();
function node(id) {
  if (!nodes.has(id)) nodes.set(id, {
    id, textContent: '', innerHTML: '', value: '', disabled: false, hidden: false,
    dataset: {}, attributes: {}, scrollTop: 0, scrollHeight: 0, open: false,
    setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; },
    showModal() { this.open = true; }, close() { this.open = false; },
    addEventListener(name, fn) { handlers[`${id}:${name}`] = fn; },
    querySelectorAll() { return []; }
  });
  return nodes.get(id);
}
const document = {
  documentElement: {}, hidden: false,
  querySelector(selector) { return node(selector.slice(1)); },
  addEventListener(name, fn) { handlers[`document:${name}`] = fn; }
};
const window = { location: { search: '' }, addEventListener(name, fn) { handlers[`window:${name}`] = fn; } };
const localStorage = { getItem() { return null; }, setItem() {} };
const conversations = [
  { id: 11, guest_request_id: 5, incident_type: 'Plomberie', room_number: '101', technician_name: 'Tech', assigned_user_id: 2, assigned_by_name: 'Principal Admin', assigned_by_admin_profile: 'principal', last_message: 'First <img> preview' },
  { id: 12, guest_request_id: 6, incident_type: 'Plomberie', room_number: '101', technician_name: 'Tech', assigned_user_id: 2, assigned_by_name: 'Second Admin', assigned_by_admin_profile: 'secondary', last_message: 'Second preview' }
];
const details = id => ({ user_id: 2, read_cursor: 2, has_more: false, conversation: { ...conversations.find(c => c.id === id), description: `Incident ${id}` }, messages: [
  { id: 1, sender_user_id: 1, sender_name: 'Admin', sender_kind: 'management', sender_admin_profile: 'principal', body: `Message ${id}`, created_at: 'now' },
  { id: 2, sender_user_id: 2, sender_name: 'Tech', sender_kind: 'technician', body: 'Reçu', created_at: 'now' }
] });
const response = json => ({ ok: true, status: 200, json: async () => json });
const pendingDetails = [];
const pendingPosts = [];
let timer;
async function fetch(url, options = {}) {
  if (url.includes('mia_auth.php')) return response({ user: { id: 2, name: 'Tech', role: 'technician' }, csrf: 'token' });
  assert.equal(options.headers.get('X-MIA-Expected-User'), '2');
  if (options.method === 'POST') return new Promise((resolve, reject) => pendingPosts.push({ body: JSON.parse(options.body), resolve, reject }));
  if (url.includes('?id=')) return new Promise(resolve => pendingDetails.push({ id: Number(url.split('=')[1]), resolve }));
  return response({ data: { conversations, user_id: 2 } });
}
const flush = () => new Promise(resolve => setImmediate(resolve));
function clickConversation(id) {
  handlers['list:click']({ target: { closest() { return { dataset: { id: String(id) } }; } } });
}
function completeDetail(index) {
  const item = pendingDetails[index];
  item.resolve(response({ data: details(item.id) }));
}

(async () => {
  useBrowser({
    document, window, localStorage, fetch, Headers, URLSearchParams, AbortController, setTimeout, clearTimeout, setInterval(fn) { timer = fn; }, encodeURIComponent
  });
  delete require.cache[require.resolve('../public/assets/js/messages.js')];
  require('../public/assets/js/messages.js');
  await flush();
  assert.match(node('currentAccount').textContent, /Tech/);
  assert.match(node('list').innerHTML, /URG-000005/);
  assert.match(node('list').innerHTML, /URG-000006/);
  assert.match(node('list').innerHTML, /conversation-person">Principal Admin/);
  assert.match(node('list').innerHTML, /conversation-person">Second Admin/);
  assert.match(node('list').innerHTML, /First &lt;img&gt; preview/);

  clickConversation(11);
  assert.equal(node('send').disabled, true);
  completeDetail(0);
  await flush();
  assert.equal(node('send').disabled, false);
  assert.equal(node('chatTitle').textContent, 'Principal Admin');
  assert.match(node('chatSubtitle').textContent, /URG-000005/);
  assert.match(node('messages').innerHTML, /sender-management/);
  assert.match(node('messages').innerHTML, /Admin principal/);
  assert.match(node('messages').innerHTML, /sender-technician mine/);
  handlers['language:click']();
  assert.equal(document.documentElement.dir, 'rtl');
  assert.match(node('messages').innerHTML, /المدير الرئيسي/);
  assert.match(node('list').innerHTML, /المدير الثانوي/);
  handlers['language:click']();

  node('message').value = 'Draft for first request';
  clickConversation(12);
  assert.equal(node('messages').innerHTML, '');
  assert.equal(node('send').disabled, true);
  assert.equal(node('ack').disabled, true);
  await handlers['form:submit']({ preventDefault() {} });
  assert.equal(pendingPosts.length, 0, 'Cannot send while the new conversation is loading');
  clickConversation(11);
  completeDetail(1);
  await flush();
  assert.equal(node('messages').innerHTML, '', 'A late response from another conversation must be ignored');
  completeDetail(2);
  await flush();
  assert.equal(node('message').value, 'Draft for first request');
  assert.match(node('messages').innerHTML, /Message 11/);

  const sending = handlers['form:submit']({ preventDefault() {} });
  assert.equal(pendingPosts[0].body.id, 11);
  assert.equal(node('send').disabled, true);
  clickConversation(12);
  assert.match(node('chatSubtitle').textContent, /URG-000005/, 'Cannot switch while a send is in flight');
  pendingPosts[0].resolve(response({ success: true }));
  await flush();
  completeDetail(3);
  await sending;
  assert.equal(node('message').value, '');
  assert.equal(node('send').disabled, false);

  const confirming = handlers['ack:click']();
  assert.equal(pendingPosts[1].body.id, 11);
  assert.equal(pendingPosts[1].body.action, 'acknowledge');
  clickConversation(12);
  assert.match(node('chatSubtitle').textContent, /URG-000005/);
  pendingPosts[1].resolve(response({ success: true }));
  await flush();
  completeDetail(4);
  await confirming;

  node('message').value = 'Possibly sent';
  const uncertainSend = handlers['form:submit']({ preventDefault() {} });
  pendingPosts[2].reject(new Error('connection lost'));
  await uncertainSend;
  assert.equal(node('message').value, 'Possibly sent', 'Do not discard the draft if the send result is unknown');
  assert.match(node('error').textContent, /Vérifiez la conversation avant de réessayer/);

  timer();
  await flush();
  handlers['window:storage']({ key: 'mia-session-revision' });
  assert.equal(node('send').disabled, true);
  assert.equal(node('messages').innerHTML, '');
  assert.match(node('error').textContent, /session a expiré|compte a changé/i);
  completeDetail(5);
  await flush();
  assert.equal(node('messages').innerHTML, '', 'Late response must not restore a blocked session');

  const managerNodes = new Map();
  function managerNode(id) {
    if (!managerNodes.has(id)) managerNodes.set(id, {
      textContent: '', innerHTML: '', value: '', disabled: false, hidden: false, dataset: {}, attributes: {}, open: false,
      setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; },
      showModal() { this.open = true; }, close() { this.open = false; },
      addEventListener() {}, querySelectorAll() { return []; }
    });
    return managerNodes.get(id);
  }
  const managerDocument = { documentElement: {}, querySelector: selector => managerNode(selector.slice(1)), addEventListener() {} };
  const managerWindow = { location: { search: '?conversation=12' }, addEventListener() {} };
  async function managerFetch(url) {
    if (url.includes('mia_auth.php')) return response({ user: { id: 1, name: 'Admin', role: 'super_admin', admin_profile: 'principal' }, csrf: 'token' });
    if (url.includes('?id=')) return response({ data: { ...details(12), user_id: 1 } });
    // The linked conversation can be older than the first page of the list.
    return response({ data: { conversations: [conversations[0]], user_id: 1 } });
  }
  useBrowser({
    document: managerDocument, window: managerWindow, localStorage, fetch: managerFetch, Headers, URLSearchParams, AbortController, setTimeout, clearTimeout, setInterval() {}, encodeURIComponent
  });
  delete require.cache[require.resolve('../public/assets/js/messages.js')];
  require('../public/assets/js/messages.js');
  await flush();
  await flush();
  assert.equal(managerNode('chatTitle').textContent, 'Tech', 'Managers should see the assigned technician');
  assert.match(managerNode('chatSubtitle').textContent, /URG-000006/, 'A direct link should open its permitted conversation');
  assert.match(managerNode('list').innerHTML, /conversation-person">Tech/);
  assert.match(managerNode('messages').innerHTML, /sender-management mine/);
  assert.match(managerNode('messages').innerHTML, /sender-technician/);
  assert.equal(managerNode('ack').hidden, true, 'Manager must not confirm for the technician');
  console.log('Passed: incident references, stable sender roles, switching races, drafts, send/confirm targeting and session changes.');
})().catch(error => { console.error(error); process.exitCode = 1; });
