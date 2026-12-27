'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const qr = require('../public/assets/js/qr-code.js');

// Version sizes and dark module / finder / timing checks
const cases = [
  ['MIA-EQ-001', 21],
  ['MIA-EQ-CHILLER-LOBBY-001', 25],
  ['https://gestion-hoteliers.vercel.app/equipment.html?qr=MIA-EQ-001', 37],
];

for (const [text, expectedSize] of cases) {
  const mat = qr.encode(text);
  assert.equal(mat.length, expectedSize, `unexpected matrix size for ${text}`);
  assert.equal(mat[0][0], 1, 'top-left finder corner must be dark');
  assert.equal(mat[0][expectedSize - 1], 1, 'top-right finder corner must be dark');
  assert.equal(mat[expectedSize - 1][0], 1, 'bottom-left finder corner must be dark');
  assert.equal(mat[expectedSize - 8][8], 1, 'dark module must be set');
  assert.equal(mat[6][8], 1, 'horizontal timing pattern must start dark');
  assert.equal(mat[6][9], 0, 'horizontal timing pattern must alternate');

  const markup = qr.svg(text, 180);
  assert.match(markup, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="180" height="180"/);
  assert.match(markup, /<path d="M/);
}

assert.throws(() => qr.encode('A'.repeat(120)), /too long/);

const equipmentJs = fs.readFileSync('public/assets/js/equipment.js', 'utf8');
assert.doesNotMatch(equipmentJs, /api\.qrserver\.com/, 'equipment.js must not rely on external qrserver API');
assert.match(equipmentJs, /window\.MiaQR/, 'equipment.js must use local MiaQR generator');

const equipmentHtml = fs.readFileSync('public/equipment.html', 'utf8');
assert.match(equipmentHtml, /assets\/js\/qr-code\.js/, 'equipment.html must load local qr-code.js');

const htaccess = fs.readFileSync('.htaccess', 'utf8');
assert.match(htaccess, /Permissions-Policy "camera=\(self\)/, '.htaccess must allow same-origin camera access');

console.log('Passed: local QR SVG generation, offline equipment QR, and camera=(self) policy.');
