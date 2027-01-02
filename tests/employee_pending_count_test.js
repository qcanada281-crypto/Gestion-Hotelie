'use strict';
const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');
const badge = { hidden: true, textContent: '', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } };
const context = {
  document: { querySelector: () => badge },
  fetch: async () => ({ ok: true, json: async () => ({ data: { conversations: [{ acknowledged_at: null }, { acknowledged_at: 'now' }] } }) }),
  setInterval() {}
};
useBrowser(context);
require('../public/assets/js/employee-message-count.js');
setImmediate(() => {
  try {
    assert.equal(badge.hidden, false);
    assert.equal(badge.textContent, '(1 mission)');
    assert.match(badge.attributes['aria-label'], /confirmation/);
    console.log('Passed: pending assignments remain distinct from unread messages.');
  } catch (error) { console.error(error); process.exitCode = 1; }
});
