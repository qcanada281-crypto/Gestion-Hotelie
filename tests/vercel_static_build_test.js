'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildStatic } = require('../scripts/build-vercel-static');

function cleanup(root) {
  const tempBase = fs.realpathSync(os.tmpdir());
  const resolved = fs.realpathSync(root);
  if (path.dirname(resolved) !== tempBase || !path.basename(resolved).startsWith('mia-vercel-test-')) throw new Error('Unsafe test cleanup path');
  fs.rmSync(resolved, { recursive: true });
}

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mia-vercel-test-'));
try {
  const output = path.join(root, 'output');
  buildStatic(path.join(__dirname, '..', 'public'), output);
  for (const file of ['index.html','landing.html','login.html','manifest.json','sw.js','offline.html','assets/js/pwa-install.js','assets/mia-app-icon-192.png','assets/images/mia-hero.avif']) {
    assert.ok(fs.statSync(path.join(output, file)).isFile(), `Missing public file: ${file}`);
  }
  for (const excluded of ['api','uploads','.htaccess']) assert.equal(fs.existsSync(path.join(output, excluded)), false, `${excluded} must not be published`);
  const routes = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8')).routes;
  for (const requestPath of ['/api/mia_auth.php','/uploads/guest-requests/photo.jpg','/nested/test.php']) {
    assert.ok(routes.some(route => route.status === 404 && new RegExp(`^${route.src}$`, 'i').test(requestPath)), `Missing deny route: ${requestPath}`);
  }
  assert.ok(!routes.some(route => new RegExp(`^${route.src}$`, 'i').test('/landing.html')), 'The landing page must stay accessible');
  const inspect = dir => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      assert.equal(entry.isSymbolicLink(), false);
      assert.notEqual(entry.name[0], '.');
      if (entry.isDirectory()) { assert.ok(!['api','uploads'].includes(entry.name.toLowerCase())); inspect(path.join(dir, entry.name)); }
      else assert.notEqual(path.extname(entry.name).toLowerCase(), '.php');
    }
  };
  inspect(output);
  assert.throws(() => buildStatic(path.join(__dirname, '..', 'public'), output), /already exists/);

  const sample = path.join(root, 'sample'); fs.mkdirSync(sample);
  fs.writeFileSync(path.join(sample, 'index.html'), 'ok');
  fs.writeFileSync(path.join(sample, 'secret.php'), '<?php');
  fs.mkdirSync(path.join(sample, 'uploads')); fs.writeFileSync(path.join(sample, 'uploads', 'private.jpg'), 'private');
  buildStatic(sample, path.join(root, 'sample-output'));
  assert.equal(fs.existsSync(path.join(root, 'sample-output', 'secret.php')), false);
  assert.equal(fs.existsSync(path.join(root, 'sample-output', 'uploads')), false);
  console.log('Passed: Vercel output keeps the public interface and excludes PHP, uploads and hidden files.');
} finally {
  cleanup(root);
}
