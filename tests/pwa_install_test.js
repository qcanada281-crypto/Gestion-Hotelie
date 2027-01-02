const assert = require('node:assert/strict');
const fs = require('node:fs');
const useBrowser = require('./helpers/browser');

function setup({ ua = 'Android Chrome', secure = true, standalone = false, lang = 'fr', loading = false, install } = {}) {
  const events = {};
  const language = { addEventListener: (name, fn) => { language[name] = fn; } };
  const button = { hidden: true, disabled: false, attributes: {}, addEventListener(name, fn) { this[name] = fn; }, setAttribute(name, value) { this.attributes[name] = value; } };
  const help = { hidden: true, textContent: '' };
  const document = { readyState: loading ? 'loading' : 'complete', documentElement: { lang }, addEventListener(name, fn) { this[name] = fn; }, querySelector: selector => selector === '#installAppButton' ? button : help, querySelectorAll: () => [language] };
  const window = { isSecureContext: secure, matchMedia: () => ({ matches: standalone }), addEventListener: (name, fn) => { events[name] = fn; } };
  const context = { document, window, navigator: { userAgent: ua, install }, setTimeout: fn => fn() };
  useBrowser(context);
  delete require.cache[require.resolve('../public/assets/js/pwa-install.js')];
  require('../public/assets/js/pwa-install.js');
  return { events, button, help, document, language };
}

(async () => {
  const android = setup();
  assert.equal(android.button.hidden, false);
  await android.button.click();
  assert.match(android.help.textContent, /Chrome/);
  assert.equal(android.button.attributes['aria-expanded'], 'true');
  let prompted = 0, prevented = false;
  android.events.beforeinstallprompt({ preventDefault() { prevented = true; }, async prompt() { prompted++; return { outcome: 'accepted' }; } });
  assert.equal(prevented, true);
  assert.match(android.help.textContent, /Installation disponible/);
  await android.button.click();
  assert.equal(prompted, 1);
  assert.match(android.help.textContent, /Installation demandée/);
  await android.button.click();
  assert.equal(prompted, 1, 'install event must only be consumed once');
  android.events.appinstalled();
  assert.equal(android.button.hidden, true);
  assert.equal(android.help.hidden, true);

  for (const ua of ['iPhone Safari', 'iPhone WhatsApp', 'iPhone AppleWebKit']) {
    const phone = setup({ ua });
    const guide = { showModal() { this.open = true; }, close() { this.open = false; } };
    const notice = {};
    phone.document.querySelector = selector => ({ '#iosInstall': guide, '#iosOpenSafari': notice })[selector];
    await phone.button.click();
    assert.equal(guide.open, true);
    assert.equal(notice.hidden, ua === 'iPhone Safari');
    phone.events.appinstalled();
    assert.equal(guide.open, false);
  }
  const ios = setup({ ua: 'iPhone Safari' });
  await ios.button.click();
  assert.match(ios.help.textContent, /Safari/);
  ios.document.documentElement.lang = 'ar';
  ios.language.click();
  assert.match(ios.help.textContent, /الشاشة الرئيسية/);

  const insecure = setup({ secure: false });
  await insecure.button.click();
  assert.match(insecure.help.textContent, /HTTPS/);
  const alreadyInstalled = setup({ standalone: true });
  assert.equal(alreadyInstalled.button.hidden, true);
  const cancelled = setup();
  cancelled.events.beforeinstallprompt({ preventDefault() {}, async prompt() { return { outcome: 'dismissed' }; } });
  await cancelled.button.click();
  assert.match(cancelled.help.textContent, /annulée/);
  const failed = setup();
  failed.events.beforeinstallprompt({ preventDefault() {}, async prompt() { throw Error('unsupported'); } });
  await failed.button.click();
  assert.match(failed.help.textContent, /Chrome/);

  const early = setup({ loading: true });
  let finishPrompt;
  early.events.beforeinstallprompt({ preventDefault() {}, prompt() { return new Promise(resolve => { finishPrompt = resolve; }); } });
  early.document.DOMContentLoaded();
  assert.equal(early.button.hidden, false);
  const pending = early.button.click();
  assert.match(early.help.textContent, /Confirmez/);
  finishPrompt({ outcome: 'accepted' });
  await pending;
  assert.match(early.help.textContent, /Installation demandée/);

  for (const ua of ['Windows Chrome', 'Android Chrome']) {
    let calls = 0, finish;
    const device = setup({ ua, install() { calls++; return new Promise(resolve => { finish = resolve; }); } });
    const first = device.button.click();
    assert.equal(calls, 1, 'native install must start during the click');
    await device.button.click();
    assert.equal(calls, 1);
    finish({});
    await first;
    assert.equal(device.button.hidden, true);
  }
  const rejected = setup({ install: async () => { throw { name: 'AbortError' }; } });
  await rejected.button.click();
  assert.match(rejected.help.textContent, /annulée/);
  assert.equal(rejected.button.disabled, false);
  const embedded = setup({ ua: 'Android; wv)', lang: 'ar' });
  await embedded.button.click();
  assert.match(embedded.help.textContent, /افتح الرابط/);
  const html = fs.readFileSync('public/landing.html', 'utf8');
  assert.match(html, /rel="manifest" href="manifest.json" crossorigin="use-credentials"/);
  assert.ok(html.indexOf('pwa-install.js') < html.indexOf('rel="manifest"'));
  const manifest = JSON.parse(fs.readFileSync('public/manifest.json', 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.id, './landing.html', 'updates must keep the installed PWA identity');
  assert.equal(manifest.start_url, './landing.html');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.short_name, 'MIA Hotels');
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512' && icon.purpose === 'maskable'), 'Android needs a maskable launcher icon');
  for (const icon of manifest.icons) {
    const png = fs.readFileSync('public/' + icon.src);
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
  console.log('Passed: Android prompt, manual Android/iOS, HTTPS, cancellation, installed state and manifest icons.');
})().catch(error => { console.error(error); process.exitCode = 1; });
