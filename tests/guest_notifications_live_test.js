const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');

function createBrowser(page) {
  const elements = new Map();
  const timers = new Map();
  const documentEvents = {};
  const windowEvents = {};
  let requests = [];
  let offline = false;
  let toasts = 0;
  class Element {
    constructor() {
      this.hidden = false; this.textContent = ''; this.innerHTML = ''; this.dataset = {}; this.style = {};
      this.classList = { add() {}, remove() {}, toggle() {} };
    }
    addEventListener() {} setAttribute() {} append() {} insertBefore() {} remove() {} scrollIntoView() {}
    querySelector() { return new Element(); } querySelectorAll() { return []; }
  }
  function element(selector) { if (!elements.has(selector)) elements.set(selector, new Element()); return elements.get(selector); }
  const document = {
    hidden: false, documentElement: { lang: 'fr', dir: 'ltr' }, body: new Element(),
    querySelector: element, querySelectorAll: () => [], createElement: () => new Element(),
    addEventListener: (name, callback) => { documentEvents[name] = callback; }
  };
  const window = { location: { href: 'http://localhost/public/' + page + '.html' }, addEventListener: (name, fn) => { windowEvents[name] = fn; }, showGuestNotificationToast: () => { toasts++; } };
  const response = data => ({ ok: true, status: 200, json: async () => data });
  const context = {
    document, window, location: { search: '' }, URL, URLSearchParams, Intl, Date, Set, console,
    localStorage: { getItem: () => 'fr', setItem() {} }, navigator: {},
    setInterval: (fn, delay) => { timers.set(delay, fn); }, setTimeout: fn => { fn(); },
    addEventListener() {},
    fetch: async url => {
      if (String(url).includes('mia_auth.php')) return response({ user: { establishment_id: 1 } });
      if (String(url).includes('mia_guest_requests.php')) { if (offline) throw Error('offline'); return response({ data: { requests } }); }
      if (String(url).includes('mia_dashboard.php')) return response({ data: { notifications: [] } });
      if (String(url).includes('mia_work_orders.php')) return response({ data: { work_orders: [] } });
      if (String(url).includes('mia_employee_requests.php')) return response({ data: [] });
      throw Error('Unexpected request: ' + url);
    }
  };

  useBrowser(context);
  delete require.cache[require.resolve('../public/assets/js/guest-notification-poller.js')];
  require('../public/assets/js/guest-notification-poller.js');
  if (page === 'home') require('../public/assets/js/home.js');
  else require('../public/assets/js/app.js');
  return { elements, timers, documentEvents, windowEvents, toastCount: () => toasts, setRequests: value => { requests = value; }, setOffline: value => { offline = value; } };
}

(async () => {
  for (const page of ['home','dashboard']) {
    const browser = createBrowser(page);
    await new Promise(resolve => setImmediate(resolve));
    assert.ok(browser.timers.has(3000), `${page}: 3-second update not configured`);
    browser.setRequests([{ id: 777, status: 'new', room_number: 'TEST', incident_type: 'Plomberie', requester_phone: '000000', created_at: '2026-12-25' }]);
    await browser.timers.get(3000)();
    const list = browser.elements.get(page === 'home' ? '#registrationNotifications' : '#noticeList');
    const badge = browser.elements.get(page === 'home' ? '#notificationCount' : '#notificationButton .notification-dot');
    assert.match(list.innerHTML, /TEST/, `${page}: new report missing`);
    assert.equal(badge.hidden, false, `${page}: badge did not appear`);
    assert.equal(badge.textContent, '1');
    assert.equal(browser.toastCount(), 1, `${page}: new report toast missing`);
    await browser.timers.get(3000)();
    assert.equal(browser.toastCount(), 1, `${page}: existing report repeated its toast`);
    browser.setOffline(true);
    await browser.timers.get(3000)();
    assert.equal(browser.elements.get('#guestNotificationStatus').hidden, false, `${page}: connection failure hidden`);
    assert.equal(badge.textContent, '1', `${page}: last known count was lost`);
    browser.setOffline(false);
    browser.setRequests([]);
    browser.documentEvents.visibilitychange();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(browser.elements.get('#guestNotificationStatus').hidden, true);
    assert.equal(badge.hidden, true, `${page}: resolved report still counted`);
  }
  console.log('Passed: live guest report list and badge on home and dashboard, failure and reconnection.');
})().catch(error => { console.error(error); process.exitCode = 1; });
