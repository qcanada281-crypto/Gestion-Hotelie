/* Build the public, static-only Vercel deployment. PHP runs on a separate host. */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const extensions = new Set(['.html', '.css', '.js', '.json', '.webmanifest', '.svg', '.png', '.jpg', '.jpeg', '.webp', '.avif', '.ico', '.woff', '.woff2']);
const excludedDirectories = new Set(['api', 'uploads']);

function buildStatic(source, output) {
  const sourcePath = fs.realpathSync(source);
  const outputPath = path.resolve(output);
  if (outputPath === sourcePath || outputPath.startsWith(sourcePath + path.sep)) throw new Error('Output cannot be inside the public source directory');
  if (fs.existsSync(outputPath)) throw new Error('Output already exists; refusing to overwrite it');
  fs.mkdirSync(outputPath, { recursive: false });

  function copyDirectory(from, to) {
    for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const input = path.join(from, entry.name);
      const destination = path.join(to, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Symbolic links are not permitted in the static build');
      if (entry.isDirectory()) {
        if (excludedDirectories.has(entry.name.toLowerCase())) continue;
        fs.mkdirSync(destination);
        copyDirectory(input, destination);
      } else if (entry.isFile() && extensions.has(path.extname(entry.name).toLowerCase())) {
        fs.copyFileSync(input, destination, fs.constants.COPYFILE_EXCL);
      }
    }
  }
  copyDirectory(sourcePath, outputPath);
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  buildStatic(path.join(root, 'public'), path.join(root, 'vercel-public'));
  console.log('Static Vercel output created; API code and uploaded files excluded.');
}

module.exports = { buildStatic };
