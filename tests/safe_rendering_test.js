'use strict';
const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');
const flush = () => new Promise(resolve => setImmediate(resolve));
const name = 'Suite <b>42</b> & "Spa"';
const id = '7" data-extra="unexpected';

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.dataset = {};
    this.style = {};
    this.value = '';
    this.textContent = '';
  }
  set innerHTML(_) { assert.fail('Rendering should not parse HTML'); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this.children = nodes; }
  setAttribute(key, value) { this[key] = value; }
  addEventListener(type, handler) { this['on' + type] = handler; }
  showModal() { this.open = true; }
  close() { this.open = false; this.onclose?.(); }
  querySelector(selector) { assert.equal(selector, '.summary-icon'); return new Element('span'); }
  cloneNode() { return new Element(this.tag); }
  find(tag) {
    if (this.tag === tag) return this;
    for (const child of this.children) {
      const match = child.find(tag);
      if (match) return match;
    }
  }
}

function page(data, cards = [], fetch = async () => ({ ok: true, json: async () => ({ data }) })) {
  const nodes = new Map();
  function get(selector) {
    if (!nodes.has(selector)) nodes.set(selector, new Element(selector));
    return nodes.get(selector);
  }
  class Option extends Element {
    constructor(text, value) { super('option'); this.textContent = text; this.value = value; }
  }
  useBrowser({
    document: {
      documentElement: {}, querySelector: get, querySelectorAll: () => cards,
      createElement: tag => new Element(tag)
    },
    window: {}, location: { href: 'https://example.test/planning.html' }, Option,
    localStorage: { getItem: () => 'fr', setItem() {} },
    FormData: class extends Map { constructor() { super([['title', name]]); } },
    fetch
  });
  return get;
}

async function activity() {
  const card = new Element('button');
  card.dataset.category = 'security';
  const item = { id, actor_name: name, action: 'auth.login_failed', metadata: { note: name, token: 'omitted' } };
  const get = page({ actors: [{ id, name }], categories: { security: [item] }, totals: { security: 2 } }, [card]);
  get('#actor').value = id;
  require('../public/assets/js/admin-activity.js');
  await flush();
  const actor = get('#actor');
  assert.equal(actor.value, id);
  assert.equal(actor.children[1].value, id);
  assert.equal(actor.children[1].textContent, name);
  const sections = get('#activitySections');
  const row = sections.find('tbody').find('tr');
  assert.equal(row.dataset.detailId, id);
  assert.equal(row.children[1].textContent, name);
  assert.equal(row.find('span').className, 'event-result failed');
  assert.equal(sections.children[0].children.at(-1).dataset.more, 'security');
  await sections.onclick({ target: { closest: selector => selector === '[data-detail-id]' ? row.find('button') : null } });
  assert.equal(get('#activityDetail').open, true);
  const details = get('#detailBody').children;
  assert.equal(details.at(-1).find('dd').textContent, name);
  assert.ok(!details.some(pair => pair.find('dt').textContent === 'token'));
  get('#langButton').onclick();
  assert.equal(sections.find('tbody').find('button').textContent, 'التفاصيل');
}

async function planning() {
  const record = { id, name, internal_code: 'A&B' };
  const data = {
    people: [record], equipment: [record], locations: [record], can_manage: true,
    items: [{ id, title: name, status: 'scheduled', location_name: name }]
  };
  let saves = 0;
  const get = page(data, [], async (url, options) => {
    if (options?.method === 'POST') {
      saves++;
      assert.equal(JSON.parse(options.body).title, name);
      if (saves === 1) return { ok: false, json: async () => ({ error: 'Invalid plan' }) };
    } else if (saves > 1) {
      throw new Error('Refresh failed');
    }
    return { ok: true, json: async () => ({ data }) };
  });
  require('../public/assets/js/planning.js');
  await flush();
  for (const selector of ['#assignee', '#planEquipment', '#planLocation']) {
    const options = get(selector).children;
    assert.equal(options.length, 2);
    assert.equal(options[0].value, '');
    assert.equal(options[1].value, id);
    assert.equal(options[1].textContent, selector === '#planEquipment' ? 'A&B — ' + name : name);
  }
  const list = get('#planningList');
  assert.equal(list.find('strong').textContent, name);
  assert.equal(list.find('button').dataset.id, id);
  assert.equal(list.find('article').children[2].children[2].dataset.postpone, id);
  get('#newPlan').onclick();
  get('#cancelPlan').onclick();
  assert.equal(get('#planDialog').open, false);
  assert.equal(saves, 0);
  data.can_manage = false;
  await get('#refresh').onclick();
  assert.equal(list.find('article').children[2].children.length, 2);
  data.items = [];
  await get('#refresh').onclick();
  assert.match(list.find('p').textContent, /Aucune maintenance/);
  data.can_manage = true;
  await get('#refresh').onclick();
  get('#newPlan').onclick();
  const form = get('#planForm');
  let resets = 0;
  form.reset = () => { resets++; };
  const submit = () => form.onsubmit({ preventDefault() {}, target: form });
  await submit();
  assert.equal(get('#planError').textContent, 'Invalid plan');
  assert.equal(get('#planDialog').open, true);
  assert.equal(resets, 0);
  await Promise.all([submit(), submit()]);
  assert.equal(saves, 2);
  assert.equal(resets, 1);
  assert.equal(get('#planDialog').open, false);
  assert.equal(get('#message').textContent, 'Refresh failed');
  assert.equal(get('#savePlan').disabled, false);
}

activity().then(planning).then(() => {
  console.log('Passed: literal activity and planning values, details, filters and role-specific actions.');
}).catch(error => { console.error(error); process.exitCode = 1; });
