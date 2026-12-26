'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/assets/js/pwa-launch.js', 'utf8');
const html = fs.readFileSync('public/landing.html', 'utf8');

function open({ mode = '', reduced = false, ios = false, overlay = false, storage, storageBlocked = false } = {}) {
  const session = storage || new Map();
  const elements = [];
  const timers = [];
  const document = {
    body: { appendChild(element) { elements.push(element); } },
    createElement() {
      return {
        attributes: {}, className: '', innerHTML: '', removed: false,
        classList: { values: [], add(value) { this.values.push(value); } },
        setAttribute(key, value) { this.attributes[key] = value; },
        remove() { this.removed = true; }
      };
    }
  };
  const context = {
    document,
    navigator: { standalone: ios, windowControlsOverlay: { visible: overlay } },
    sessionStorage: {
      getItem(key) { if (storageBlocked) throw Error('blocked'); return session.get(key); },
      setItem(key, value) { if (storageBlocked) throw Error('blocked'); session.set(key, value); }
    },
    window: {
      matchMedia(query) { return { matches: query === '(prefers-reduced-motion: reduce)' ? reduced : query === `(display-mode: ${mode})` }; },
      setTimeout(callback, delay) { timers.push({ callback, delay }); }
    }
  };
  vm.runInNewContext(source, context);
  return { elements, timers, session };
}

assert.equal(open().elements.length, 0, 'ordinary browser must not show installed-app entrance');
assert.equal(open({ mode: 'standalone', reduced: true }).elements.length, 0, 'reduced motion skips entrance');
assert.equal(open({ mode: 'standalone', storageBlocked: true }).elements.length, 0, 'blocked storage must not hide the page');
for (const option of [{mode:'standalone'}, {ios:true}, {mode:'window-controls-overlay'}, {overlay:true}]) {
  const app = open(option);
  assert.equal(app.elements.length, 1, 'installed app shows entrance once');
  assert.equal(app.elements[0].attributes['aria-hidden'], 'true');
  assert.match(app.elements[0].innerHTML, /clipPath id="mia-launch-shape"/);
  assert.deepEqual(app.timers.map(timer => timer.delay), [1120, 1400], 'entrance has a bounded lifetime');
  app.timers[0].callback();
  assert.ok(app.elements[0].classList.values.includes('is-exiting'));
  app.timers[1].callback();
  assert.equal(app.elements[0].removed, true);
  assert.equal(open({ ...option, storage: app.session }).elements.length, 0, 'internal navigation should not replay');
}
assert.match(html, /href="https:\/\/gestion-hoteliers\.vercel\.app\/"/);
assert.match(html, /data-i18n="officialSite"/);
for (const page of ['landing.html', 'login.html', 'home.html']) {
  const markup = fs.readFileSync(`public/${page}`, 'utf8');
  assert.equal((markup.match(/assets\/js\/pwa-launch\.js/g) || []).length, 1, `${page} must load one shared entrance`);
  assert.equal((markup.match(/assets\/css\/pwa-launch\.css/g) || []).length, 1, `${page} must load the matching style once`);
  assert.doesNotMatch(markup, /assets\/(?:js|css)\/splash\.(?:js|css)/, `${page} must not load the competing entrance`);
}
console.log('Passed: standalone entrance, session isolation, reduced motion, bounded removal and official link.');
