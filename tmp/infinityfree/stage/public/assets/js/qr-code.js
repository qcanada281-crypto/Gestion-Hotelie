/* Local zero-dependency QR Code SVG generator (Byte mode, EC Level M, Versions 1-6). */
(() => {
  'use strict';

  // GF(256) with primitive polynomial 0x11d (285)
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  const gfMul = (a, b) => (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const msg = new Uint8Array(data.length + ecLen);
    msg.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = msg[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return msg.slice(data.length);
  }

  // Version table for EC Level M: [version, size, totalDataBytes, ecBytesPerBlock, numBlocks, alignCenters]
  const VERSIONS = [
    [1, 21, 16, 10, 1, []],
    [2, 25, 28, 16, 1, [6, 18]],
    [3, 29, 44, 26, 1, [6, 22]],
    [4, 33, 64, 18, 2, [6, 26]],
    [5, 37, 86, 24, 2, [6, 30]],
    [6, 41, 108, 16, 4, [6, 34]],
  ];

  // Format info for EC Level M (00) + mask 0..7, precomputed BCH(15,5) ^ 0x5412
  const FORMAT_M = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0];

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(str));
    const s = unescape(encodeURIComponent(str));
    const out = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function encodeData(bytes, versionSpec) {
    const [, , totalData, ecPerBlock, numBlocks] = versionSpec;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8); // Char count (8 bits for versions 1-9)
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    const pads = [0xec, 0x11];
    for (let i = 0; data.length < totalData; i++) data.push(pads[i % 2]);

    const blockDataLen = Math.floor(totalData / numBlocks);
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < numBlocks; b++) {
      const start = b * blockDataLen;
      const slice = data.slice(start, start + blockDataLen);
      dataBlocks.push(slice);
      ecBlocks.push(Array.from(rsRemainder(slice, ecPerBlock)));
    }

    const interleaved = [];
    for (let i = 0; i < blockDataLen; i++) {
      for (let b = 0; b < numBlocks; b++) interleaved.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) interleaved.push(ecBlocks[b][i]);
    }
    return interleaved;
  }

  function makeMatrix(size) {
    return Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  }

  function placeFinder(mat, r0, c0) {
    const size = mat.length;
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inBorder = r === -1 || r === 7 || c === -1 || c === 7;
        const dark = !inBorder && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        mat[rr][cc] = dark ? 1 : 0;
      }
    }
  }

  function placeAlignment(mat, r0, c0) {
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
        mat[r0 + r][c0 + c] = dark ? 1 : 0;
      }
    }
  }

  function buildBaseMatrix(versionSpec) {
    const [version, size, , , , centers] = versionSpec;
    const mat = makeMatrix(size);

    placeFinder(mat, 0, 0);
    placeFinder(mat, 0, size - 7);
    placeFinder(mat, size - 7, 0);

    // Alignment patterns
    for (const r of centers) {
      for (const c of centers) {
        if (mat[r][c] === -1) placeAlignment(mat, r, c);
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const bit = i % 2 === 0 ? 1 : 0;
      if (mat[6][i] === -1) mat[6][i] = bit;
      if (mat[i][6] === -1) mat[i][6] = bit;
    }

    // Dark module
    mat[4 * version + 9][8] = 1;

    // Reserve format info areas
    for (let i = 0; i < 9; i++) {
      if (mat[8][i] === -1) mat[8][i] = 0;
      if (mat[i][8] === -1) mat[i][8] = 0;
    }
    for (let i = 0; i < 8; i++) {
      if (mat[8][size - 1 - i] === -1) mat[8][size - 1 - i] = 0;
      if (mat[size - 1 - i][8] === -1) mat[size - 1 - i][8] = 0;
    }
    return mat;
  }

  function placeFormat(mat, mask) {
    const size = mat.length;
    const info = FORMAT_M[mask];
    const bit = i => (info >> i) & 1;

    // Top-left around finder
    for (let i = 0; i <= 5; i++) mat[8][i] = bit(14 - i);
    mat[8][7] = bit(8);
    mat[8][8] = bit(7);
    mat[7][8] = bit(6);
    for (let i = 0; i <= 5; i++) mat[5 - i][8] = bit(5 - i);

    // Bottom-left & top-right
    for (let i = 0; i <= 6; i++) mat[size - 1 - i][8] = bit(14 - i);
    for (let i = 0; i <= 7; i++) mat[8][size - 8 + i] = bit(7 - i);
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function penalty(mat) {
    const n = mat.length;
    let score = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mat[r][c] === mat[r][c - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mat[r][c] === mat[r - 1][c]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    return score;
  }

  function encode(text) {
    const bytes = utf8Bytes(String(text ?? ''));
    const versionSpec = VERSIONS.find(v => bytes.length + 2 <= v[2]);
    if (!versionSpec) throw new Error('QR payload too long (max 106 UTF-8 bytes)');
    const codewords = encodeData(bytes, versionSpec);
    const bits = [];
    for (const cw of codewords) {
      for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1);
    }

    const base = buildBaseMatrix(versionSpec);
    const size = versionSpec[1];
    const dataCoords = [];
    let dir = -1;
    for (let c = size - 1; c >= 1; c -= 2) {
      if (c === 6) c--;
      for (let step = 0; step < size; step++) {
        const r = dir === -1 ? size - 1 - step : step;
        for (let off = 0; off < 2; off++) {
          const cc = c - off;
          if (base[r][cc] === -1) dataCoords.push([r, cc]);
        }
      }
      dir = -dir;
    }

    let bestMat = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const mat = base.map(row => new Int8Array(row));
      for (let i = 0; i < dataCoords.length; i++) {
        const [r, c] = dataCoords[i];
        const bit = i < bits.length ? bits[i] : 0;
        mat[r][c] = bit ^ (maskFn(m, r, c) ? 1 : 0);
      }
      placeFormat(mat, m);
      const s = penalty(mat);
      if (s < bestScore) { bestScore = s; bestMat = mat; }
    }
    return bestMat;
  }

  function svg(text, pixelSize = 180) {
    const mat = encode(text);
    const quiet = 4;
    const dim = mat.length + quiet * 2;
    let paths = '';
    for (let r = 0; r < mat.length; r++) {
      for (let c = 0; c < mat.length; c++) {
        if (mat[r][c] === 1) paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><rect width="${dim}" height="${dim}" fill="#fff"/><path d="${paths}" fill="#111827"/></svg>`;
  }

  const api = { encode, svg };
  if (typeof window !== 'undefined') window.MiaQR = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
