'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function testHome() {
  const calls = [], notices = [], events = [];
  let poll, dialog = false;
  const guest = { id: 9, status: 'new' };
  const data = { user: { id: 2 }, guests: [guest], unread: 4, unavailable: [] };
  const page = {
    window: {
      addEventListener() {},
      showGuestNotificationToast: items => notices.push(items.map(item => item.id))
    },
    document: {
      documentElement: { lang: 'fr' },
      addEventListener() {},
      querySelector: () => dialog,
      dispatchEvent: event => events.push(event.type)
    },
    Event,
    setInterval: handler => { poll = handler; },
    fetch: async url => {
      calls.push(url);
      const payload = url.includes('?')
        ? { user: 2, guests: [{ id: 10, status: 'new' }] }
        : { data, csrf: 'fixture' };
      return { ok: true, json: () => payload };
    }
  };
  vm.runInNewContext(fs.readFileSync('public/assets/js/home-data.js', 'utf8'), page);
  assert.equal((await page.window.MiaHome.load()).unread, 4);
  assert.deepEqual(calls, ['api/mia_home.php']);
  assert.equal(notices.length, 0);
  page.document.hidden = true;
  await poll();
  assert.equal(calls.length, 1);
  page.document.hidden = false;
  dialog = true;
  await Promise.all([poll(), poll()]);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /since=9$/);
  assert.equal(events.length, 0);
  dialog = false;
  await poll();
  assert.match(calls[2], /since=10$/);
  assert.deepEqual(notices, [[10]]);
  assert.deepEqual(events, ['mia:reload']);
  console.log('Passed: single dashboard request, incremental updates and deferred refresh.');
}

testHome().catch(error => { console.error(error); process.exitCode = 1; });
