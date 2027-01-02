'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const useBrowser = require('./helpers/browser');

const html = fs.readFileSync('public/landing.html', 'utf8');

function open({ mode = '', reduced = false, ios = false, overlay = false, storage, storageBlocked = false, referrer = '', hidden = false, hostname = 'example.test', pathname = '/landing.html', deferFrames = false, cssUnavailable = false } = {}) {
  const session = storage || new Map();
  const elements = [];
  const timers = [];
  const frames = [];
  const events = {};
  let now = 0;
  const document = {
    referrer, hidden,
    body: { appendChild(element) { elements.push(element); } },
    addEventListener(name, callback) { events[name] = callback; },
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
    document, URL,
    Date: class extends Date { static now() { return now; } },
    navigator: { standalone: ios, windowControlsOverlay: { visible: overlay } },
    sessionStorage: {
      getItem(key) { if (storageBlocked) throw Error('blocked'); return session.get(key); },
      setItem(key, value) { if (storageBlocked) throw Error('blocked'); session.set(key, value); }
    },
    window: {
      location: { origin: 'https://example.test', hostname, pathname },
      matchMedia(query) { return { matches: query === '(prefers-reduced-motion: reduce)' ? reduced : query === `(display-mode: ${mode})` }; },
      getComputedStyle() { return {position:cssUnavailable ? 'static' : 'fixed'}; },
      requestAnimationFrame(callback) { if (deferFrames) frames.push(callback); else callback(); },
      setTimeout(callback, delay) { timers.push({ callback, delay }); }
    }
  };
  useBrowser(context);
  delete require.cache[require.resolve('../public/assets/js/pwa-launch.js')];
  require('../public/assets/js/pwa-launch.js');
  return { document, events, elements, timers, frames, session, advance(ms) { now += ms; } };
}

assert.equal(open({ pathname:'/login.html' }).elements.length, 0, 'ordinary browser must not show entrance on non-entry pages');
assert.equal(open({ hostname:'localhost' }).elements.length, 1, 'the normal local landing URL should show the entrance');
assert.equal(open({ hostname:'127.0.0.1' }).elements.length, 1, 'loopback preview should work in a normal browser');
assert.equal(open({ hostname:'localhost', storage: new Map([['mia-launch-shown-v2','1']]), referrer:'https://example.test/landing.html' }).elements.length, 1, 'entry page should replay even in an existing session');
assert.equal(open({ hostname:'localhost', pathname:'/login.html' }).elements.length, 0, 'ordinary local visits to other pages must not show the entrance');
assert.equal(open({ hostname:'example.test' }).elements.length, 1, 'public entry page shows the entrance as requested');
assert.equal(open({ hostname:'localhost', reduced:true }).elements.length, 0, 'entry page entrance must respect reduced motion');
assert.equal(open({ mode: 'standalone', reduced: true }).elements.length, 0, 'reduced motion skips entrance');
assert.equal(open({ mode: 'standalone', storageBlocked: true }).elements.length, 1, 'blocked storage must not prevent the entrance');
const noStyles = open({ mode:'standalone', cssUnavailable:true });
assert.equal(noStyles.elements[0].removed, true, 'missing styles must not leave unstyled content on the page');
assert.equal(noStyles.timers.length, 0);
for (const option of [{mode:'standalone'}, {ios:true}, {mode:'window-controls-overlay'}, {overlay:true}]) {
  const app = open(option);
  assert.equal(app.elements.length, 1, 'installed app shows entrance once');
  assert.equal(app.elements[0].attributes['aria-hidden'], 'true');
  assert.match(app.elements[0].innerHTML, /clipPath id="mia-launch-shape"/);
  assert.match(app.elements[0].innerHTML, /class="mia-launch-wave"/);
  assert.deepEqual(app.timers.map(timer => timer.delay), [2100, 2450], 'entrance has a bounded lifetime');
  app.timers[0].callback();
  assert.ok(app.elements[0].classList.values.includes('is-exiting'));
  app.timers[1].callback();
  assert.equal(app.elements[0].removed, true);
  assert.equal(open({ ...option, pathname: '/home.html', storage: app.session, referrer: 'https://example.test/login.html' }).elements.length, 0, 'internal navigation should not replay');
  assert.equal(open({ ...option, storage: app.session }).elements.length, 1, 'direct relaunch should replay despite restored session storage');
}
const resumed = open({ mode:'standalone' });
resumed.timers[1].callback();
resumed.document.hidden = true;
resumed.events.visibilitychange();
resumed.advance(3500);
resumed.document.hidden = false;
resumed.events.visibilitychange();
assert.equal(resumed.elements.length, 2, 'returning to a backgrounded app should replay the entrance');
resumed.timers[3].callback();
resumed.document.hidden = true;
resumed.events.visibilitychange();
resumed.advance(1000);
resumed.document.hidden = false;
resumed.events.visibilitychange();
assert.equal(resumed.elements.length, 2, 'brief interruptions should not replay the entrance');
resumed.events.click({ target: { tagName:'INPUT', type:'file' } });
resumed.document.hidden = true;
resumed.events.visibilitychange();
resumed.advance(5000);
resumed.document.hidden = false;
resumed.events.visibilitychange();
assert.equal(resumed.elements.length, 2, 'returning from a file picker must not replay the entrance');
const hiddenLaunch = open({ mode:'standalone', hidden:true });
assert.equal(hiddenLaunch.elements.length, 0, 'do not animate while hidden');
hiddenLaunch.document.hidden = false;
hiddenLaunch.events.visibilitychange();
assert.equal(hiddenLaunch.elements.length, 1, 'start the entrance when the app becomes visible');
const interruptedPaint = open({ mode:'standalone', deferFrames:true });
assert.equal(interruptedPaint.elements.length, 1, 'render the static mark before starting the wave');
assert.equal(interruptedPaint.timers.length, 0, 'do not start the timer before rendering');
interruptedPaint.document.hidden = true;
interruptedPaint.events.visibilitychange();
interruptedPaint.frames.shift()();
interruptedPaint.frames.shift()();
assert.equal(interruptedPaint.elements[0].removed, true, 'cancel a frame if the page became hidden');
interruptedPaint.document.hidden = false;
interruptedPaint.events.visibilitychange();
assert.equal(interruptedPaint.elements.length, 2, 'retry the entrance when visible');
interruptedPaint.frames.shift()();
interruptedPaint.frames.shift()();
assert.ok(interruptedPaint.elements[1].classList.values.includes('is-animating'));
assert.deepEqual(interruptedPaint.timers.map(timer => timer.delay), [2100, 2450]);
assert.match(html, /href="https:\/\/gestion-hoteliers\.vercel\.app\/"/);
assert.match(html, /data-i18n="appSite"/);
for (const page of ['landing.html', 'login.html', 'home.html']) {
  const markup = fs.readFileSync(`public/${page}`, 'utf8');
  assert.equal((markup.match(/assets\/js\/pwa-launch\.js/g) || []).length, 1, `${page} must load one shared entrance`);
  assert.equal((markup.match(/assets\/css\/pwa-launch\.css/g) || []).length, 1, `${page} must load the matching style once`);
  assert.doesNotMatch(markup, /assets\/(?:js|css)\/splash\.(?:js|css)/, `${page} must not load the competing entrance`);
}
console.log('Passed: standalone entrance, session isolation, reduced motion, bounded removal and official link.');
