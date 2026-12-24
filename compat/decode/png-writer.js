'use strict';
// Writes PNG files of every colour type, bit depth and interlace method, with random samples,
// random row filters and optional PLTE, tRNS and gAMA chunks, for the decode differential test.
const zlib = require('node:zlib');
const { rng } = require('../differential/cases');

const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const ADAM7 = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** Packs one row of samples (each < 2^depth) into bytes. */
function packRow(samples, depth) {
  if (depth === 16) return Buffer.from(samples.flatMap((s) => [s >> 8, s & 0xff]));
  if (depth === 8) return Buffer.from(samples);
  const out = Buffer.alloc(Math.ceil((samples.length * depth) / 8));
  samples.forEach((s, i) => { out[(i * depth) >> 3] |= s << (8 - depth - ((i * depth) & 7)); });
  return out;
}

function filterRow(r, row, prior, bpp) {
  const type = r.int(0, 4);
  const out = Buffer.alloc(row.length + 1);
  out[0] = type;
  for (let i = 0; i < row.length; i++) {
    const a = i >= bpp ? row[i - bpp] : 0;
    const b = prior ? prior[i] : 0;
    const c = prior && i >= bpp ? prior[i - bpp] : 0;
    const p = a + b - c;
    const pred = [0, a, b, (a + b) >> 1,
      Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c][type];
    out[i + 1] = (row[i] - pred) & 0xff;
  }
  return out;
}

function writePng(seed) {
  const r = rng(seed);
  const colorType = r.pick([0, 2, 3, 4, 6]);
  const depth = r.pick(DEPTHS[colorType]);
  const interlace = r.chance(0.3) ? 1 : 0;
  const w = r.int(1, 40);
  const h = r.int(1, 40);
  const max = 2 ** depth - 1;
  const paletteSize = colorType === 3 ? r.int(1, 2 ** depth) : 0;
  const pixels = Array.from({ length: h }, () => Array.from({ length: w }, () =>
    Array.from({ length: CHANNELS[colorType] }, () => (colorType === 3 ? r.int(0, paletteSize - 1) : r.chance(0.2) ? r.pick([0, max]) : r.int(0, max)))));
  const chunks = [];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = depth; ihdr[9] = colorType; ihdr[12] = interlace;
  chunks.push(chunk('IHDR', ihdr));
  let plte = null;
  let trns = null;
  if (r.chance(0.3)) { const g = Buffer.alloc(4); g.writeUInt32BE(r.pick([45455, 100000, 22000]), 0); chunks.push(chunk('gAMA', g)); }
  if (colorType === 3) {
    plte = Buffer.from(Array.from({ length: paletteSize * 3 }, () => r.int(0, 255)));
    chunks.push(chunk('PLTE', plte));
  }
  if (r.chance(0.4)) {
    if (colorType === 3) {
      trns = Buffer.from(Array.from({ length: r.int(1, paletteSize) }, () => r.int(0, 255)));
      chunks.push(chunk('tRNS', trns));
    }
    if (colorType === 0 || colorType === 2) {
      const key = pixels[r.int(0, h - 1)][r.int(0, w - 1)];
      trns = key;
      chunks.push(chunk('tRNS', Buffer.from(key.flatMap((s) => [s >> 8, s & 0xff]))));
    }
  }
  const bpp = Math.max(1, (CHANNELS[colorType] * depth) >> 3);
  const raw = [];
  const passes = interlace ? ADAM7 : [[0, 0, 1, 1]];
  for (const [x0, y0, dx, dy] of passes) {
    let prior = null;
    for (let y = y0; y < h; y += dy) {
      const samples = [];
      for (let x = x0; x < w; x += dx) samples.push(...pixels[y][x]);
      if (samples.length === 0) continue;
      const row = packRow(samples, depth);
      raw.push(filterRow(r, row, prior, bpp));
      prior = row;
    }
  }
  chunks.push(chunk('IDAT', zlib.deflateSync(Buffer.concat(raw), { level: r.int(0, 9) })));
  chunks.push(chunk('IEND', Buffer.alloc(0)));
  return { bytes: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ...chunks]), colorType, depth, interlace, w, h, pixels, plte, trns };
}

module.exports = { writePng, chunk };
