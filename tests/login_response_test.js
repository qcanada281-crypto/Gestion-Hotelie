'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/assets/js/login-refined.js', 'utf8');

async function submitWith(response) {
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
  const location = { assign() {} };
  const localStorage = { getItem() { return null; }, setItem() {} };
  vm.runInNewContext(source, { document, navigator: {}, localStorage, FormData, location, fetch: async () => response });
  await submitHandler({ preventDefault() {} });
  assert.equal(submit.disabled, false);
  return error.textContent;
}

(async () => {
  const offline = await submitWith({ status: 403, ok: false, json: async () => { throw new SyntaxError('HTML response'); } });
  assert.match(offline, /contacter le serveur/);
  const serverError = await submitWith({ status: 500, ok: false, json: async () => ({}) });
  assert.match(serverError, /contacter le serveur/);
  const invalid = await submitWith({ status: 401, ok: false, json: async () => ({ success: false, message: 'Identifiants invalides.' }) });
  assert.equal(invalid, 'Identifiants invalides.');
  console.log('Passed: login distinguishes unavailable server from invalid credentials.');
})().catch(error => { console.error(error); process.exitCode = 1; });
