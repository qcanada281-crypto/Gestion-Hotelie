const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('public/assets/js/pwa-install.js', 'utf8');
function setup({ ua = 'Android Chrome', secure = true, standalone = false, lang = 'fr' } = {}) {
  const events = {};
  const language = { addEventListener: (name, fn) => { language[name] = fn; } };
  const button = { hidden: true, disabled: false, attributes: {}, addEventListener(name, fn) { this[name] = fn; }, setAttribute(name, value) { this.attributes[name] = value; } };
  const help = { hidden: true, textContent: '' };
  const document = { documentElement: { lang }, querySelector: selector => selector === '#installAppButton' ? button : help, querySelectorAll: () => [language] };
  const window = { isSecureContext: secure, matchMedia: () => ({ matches: standalone }), addEventListener: (name, fn) => { events[name] = fn; } };
  const context = { document, window, navigator: { userAgent: ua }, setTimeout: fn => fn() };
  vm.runInNewContext(source, context);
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
  await android.button.click();
  assert.equal(prompted, 1);
  assert.match(android.help.textContent, /Installation demandée/);
  await android.button.click();
  assert.equal(prompted, 1, 'install event must only be consumed once');
  android.events.appinstalled();
  assert.equal(android.button.hidden, true);
  assert.equal(android.help.hidden, true);

  const ios = setup({ ua: 'iPhone' });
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

  const manifest = JSON.parse(fs.readFileSync('public/manifest.json', 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './landing.html');
  for (const icon of manifest.icons) {
    const png = fs.readFileSync('public/' + icon.src);
    const [width, height] = icon.sizes.split('x').map(Number);
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
  console.log('Passed: Android prompt, manual Android/iOS, HTTPS, cancellation, installed state and manifest icons.');
})().catch(error => { console.error(error); process.exitCode = 1; });
