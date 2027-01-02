'use strict';

const assert = require('node:assert/strict');
const useBrowser = require('./helpers/browser');

async function submitWith(response, crypto = globalThis.crypto) {
  let submitHandler;
  const submit = { disabled: false };
  const form = {
    addEventListener(name, handler) { if (name === 'submit') submitHandler = handler; },
    querySelector() { return submit; }
  };
  const error = { textContent: '', classList: { add() {}, remove() {} } };
  const document = {
    documentElement: { lang: 'fr' },
    querySelector(selector) { return selector === '#loginForm' ? form : selector === '#loginError' ? error : null; },
    querySelectorAll() { return []; }
  };
  class FormData { get(name) { return name === 'email' ? 'user@example.com' : 'password'; } }
  const location = { assign(page) { this.page = page; } };
  const storage = new Map();
  const localStorage = { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) };
  useBrowser({ document, window: {}, crypto, navigator: {}, localStorage, FormData, location, fetch: async () => response });
  delete require.cache[require.resolve('../public/assets/js/client-id.js')];
  require('../public/assets/js/client-id.js');
  delete require.cache[require.resolve('../public/assets/js/login-refined.js')];
  require('../public/assets/js/login-refined.js');
  await submitHandler({ preventDefault() {} });
  assert.equal(submit.disabled, false);
  if (response.ok) {
    assert.equal(location.page, 'home.html');
    assert.match(storage.get('mia-session-revision'), /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  } else {
    assert.equal(storage.has('mia-session-revision'), false);
    assert.equal(location.page, undefined);
  }
  return error.textContent;
}

function checkPasswordToggle() {
  const handlers = {};
  const input = { type: 'password' };
  const toggle = { textContent: '', attributes: {}, setAttribute(name, value) { this.attributes[name] = value; }, addEventListener(name, handler) { handlers[name] = handler; } };
  const form = { addEventListener(name, handler) { handlers[`form-${name}`] = handler; } };
  const error = { classList: { remove(name) { handlers.removed = name; } } };
  const document = {
    documentElement: { lang: 'fr' },
    querySelector(selector) { return ({ '#loginForm': form, '#loginError': error, '#loginPassword': input, '#passwordToggle': toggle })[selector] || null; },
    querySelectorAll() { return []; }
  };
  useBrowser({ document, navigator: {}, localStorage: { getItem() { return null; }, setItem() {} } });
  delete require.cache[require.resolve('../public/assets/js/login-refined.js')];
  require('../public/assets/js/login-refined.js');
  assert.equal(toggle.attributes['aria-label'], 'Afficher le mot de passe');
  handlers.click();
  assert.equal(input.type, 'text');
  assert.equal(toggle.attributes['aria-label'], 'Masquer le mot de passe');
  assert.equal(toggle.attributes['aria-pressed'], 'true');
  handlers.click();
  assert.equal(input.type, 'password');
  handlers['form-input']();
  assert.equal(handlers.removed, 'show');
}

(async () => {
  const offline = await submitWith({ status: 403, ok: false, json: async () => { throw new SyntaxError('HTML response'); } });
  assert.match(offline, /contacter le serveur/);
  const serverError = await submitWith({ status: 500, ok: false, json: async () => ({}) });
  assert.match(serverError, /contacter le serveur/);
  const invalid = await submitWith({ status: 401, ok: false, json: async () => ({ success: false, message: 'Identifiants invalides.' }) });
  assert.equal(invalid, 'Identifiants invalides.');
  const success = { status: 200, ok: true, json: async () => ({ success: true, user: { role: 'super_admin' } }) };
  await submitWith(success);
  let requested = 0;
  await submitWith(success, { getRandomValues(bytes) { requested = bytes.length; return bytes.fill(255); } });
  assert.equal(requested, 16, 'Browsers without randomUUID should use Web Crypto random bytes');
  checkPasswordToggle();
  console.log('Passed: login distinguishes unavailable server from invalid credentials.');
})().catch(error => { console.error(error); process.exitCode = 1; });
