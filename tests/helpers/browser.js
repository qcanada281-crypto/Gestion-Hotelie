'use strict';

// Each test file runs in its own Node process. Install one page at a time so
// async handlers keep their browser globals until the next fixture is opened.
const originals = new Map();

function restore() {
  for (const [key, descriptor] of originals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  }
  originals.clear();
}

function useBrowser(globals) {
  restore();
  for (const [key, value] of Object.entries(globals)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
}

process.once('beforeExit', restore);
module.exports = useBrowser;
