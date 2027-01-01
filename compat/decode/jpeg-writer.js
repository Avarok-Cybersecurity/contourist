'use strict';
// Writes JPEG files for the decode differential test: random coefficients, one, three or four
// components, any sampling factors, baseline or progressive scans with spectral selection and
// successive approximation, restart intervals, Adobe segments and EXIF orientations.
const { rng } = require('../differential/cases');
const { exifSegment } = require('./exif-writer');

const ZIGZAG = [
  0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28,
  35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
];

const u16 = (v) => [v >> 8, v & 255];
const segment = (marker, body) => Buffer.from([0xff, marker, ...u16(body.length + 2), ...body]);

/** Entropy-coded bytes: every symbol of a table is a 12-bit code, so no table is optimised. */
class BitWriter {
  constructor() { this.bytes = []; this.held = 0; this.count = 0; }
  put(value, n) {
    for (let i = n - 1; i >= 0; i--) {
      this.held = (this.held << 1) | ((value >> i) & 1);
      if (++this.count === 8) {
        this.bytes.push(this.held);
        if (this.held === 0xff) this.bytes.push(0);
        this.held = 0; this.count = 0;
      }
    }
  }
  align() { while (this.count) this.put(1, 1); }
}

// Short codes for the first symbols and long ones for the rest, so both decoding paths run.
const SYMBOLS = Array.from({ length: 256 }, (_, i) => i);
const COUNTS = [0, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 250, 0];
const CODES = (() => {
  const codes = [];
  let code = 0;
  COUNTS.forEach((n, i) => { for (let k = 0; k < n; k++) codes.push([code++, i + 1]); code <<= 1; });
  return codes;
})();
const huffman = (spec, order) => [spec, ...COUNTS, ...order];

function signed(out, v) {
  const size = v === 0 ? 0 : 32 - Math.clz32(Math.abs(v));
  return { size, bits: () => out.put(v < 0 ? v + (1 << size) - 1 : v, size) };
}

function scanWriter(out, place) {
  const symbol = (s) => out.put(...CODES[place[s]]);
  let run = 0;
  const flushRun = () => {
    if (run === 0) return;
    const r = 31 - Math.clz32(run);
    symbol(r << 4); out.put(run - (1 << r), r);
    run = 0;
  };
  const band = (block, from, to, low) => {
    let zeros = 0;
    for (let k = from; k <= to; k++) {
      const v = Math.trunc(block[ZIGZAG[k]] / (1 << low));
      if (v === 0) { zeros++; continue; }
      flushRun();
      for (; zeros > 15; zeros -= 16) symbol(0xf0);
      const s = signed(out, v);
      symbol((zeros << 4) | s.size); s.bits();
      zeros = 0;
    }
    return zeros > 0;
  };
  return {
    symbol, flushRun, signed,
    dc(block, c, low) {
      const v = block[0] >> low;
      const s = signed(out, v - c.last);
      symbol(s.size); s.bits();
      c.last = v;
    },
    baseline(block, c) { this.dc(block, c, 0); if (band(block, 1, 63, 0)) symbol(0); },
    acFirst(block, from, to, low) { if (band(block, from, to, low) && ++run === 0x7fff) flushRun(); },
    // Refines one block; its end-of-band runs are one block long.
    acRefine(block, from, to, low) {
      const now = (k) => Math.trunc(block[ZIGZAG[k]] / (1 << low));
      let last = to;
      while (last >= from && Math.abs(now(last)) !== 1) last--;
      let zeros = 0;
      let pending = [];
      const flush = () => { pending.forEach((b) => out.put(b, 1)); pending = []; };
      for (let k = from; k <= to; k++) {
        const v = now(k);
        if (v === 0) { zeros++; } else if (Math.abs(v) > 1) { pending.push(Math.abs(v) & 1); } else {
          symbol((zeros << 4) | 1); out.put(v > 0 ? 1 : 0, 1); flush();
          zeros = 0;
        }
        if (zeros === 16 && k < last) { symbol(0xf0); flush(); zeros = 0; }
      }
      if (zeros > 0 || pending.length > 0) { symbol(0); flush(); }
    },
  };
}

function randomBlock(r, density) {
  const block = new Int32Array(64);
  block[0] = r.int(-900, 900);
  for (let k = 1; k < 64; k++) if (r.chance(density / k)) block[ZIGZAG[k]] = r.int(-60, 60);
  return block;
}

/** The scans of a progressive file: DC in one or two steps, then each component's bands. */
function progressiveScans(r, count) {
  const all = Array.from({ length: count }, (_, i) => i);
  const low = r.int(0, 2);
  const scans = [{ parts: all, from: 0, to: 0, high: 0, low }];
  for (const c of all) {
    const split = r.int(2, 62);
    const acLow = r.int(0, 2);
    for (const [from, to] of [[1, split], [split + 1, 63]]) scans.push({ parts: [c], from, to, high: 0, low: acLow });
    for (let l = acLow; l > 0; l--) scans.push({ parts: [c], from: 1, to: 63, high: l, low: l - 1 });
  }
  for (let l = low; l > 0; l--) scans.push({ parts: all, from: 0, to: 0, high: l, low: l - 1 });
  return scans;
}

function writeScan(scan, frame, place, interval) {
  const out = new BitWriter();
  const w = scanWriter(out, place);
  const parts = scan.parts.map((i) => frame.components[i]);
  const one = parts.length === 1;
  const perLine = one ? parts[0].columns : frame.mcusPerLine;
  const total = one ? parts[0].columns * parts[0].rows : frame.mcusPerLine * frame.mcusPerColumn;
  const write = (c, block) => {
    if (!frame.progressive) w.baseline(block, c);
    else if (scan.from > 0) (scan.high ? w.acRefine : w.acFirst)(block, scan.from, scan.to, scan.low);
    else if (scan.high) out.put((block[0] >> scan.low) & 1, 1);
    else w.dc(block, c, scan.low);
  };
  for (let n = 0; n < total; n++) {
    if (n % interval === 0) {
      if (n > 0) { w.flushRun(); out.align(); out.bytes.push(0xff, 0xd0 + ((n / interval - 1) & 7)); }
      parts.forEach((c) => { c.last = 0; });
    }
    const [y, x] = [Math.floor(n / perLine), n % perLine];
    for (const c of parts) {
      if (one) write(c, c.blocks[y][x]);
      else for (let j = 0; j < c.v; j++) for (let i = 0; i < c.h; i++) write(c, c.blocks[y * c.v + j][x * c.h + i]);
    }
  }
  w.flushRun(); out.align();
  const head = [parts.length, ...parts.flatMap((c) => [c.id, 0]), scan.from, scan.to, (scan.high << 4) | scan.low];
  return Buffer.concat([segment(0xda, head), Buffer.from(out.bytes)]);
}

function makeFrame(r, width, height) {
  const count = r.pick([1, 3, 3, 3, 4]);
  const factors = Array.from({ length: count }, (_, i) => (i === 0 || r.chance(0.2) ? [r.pick([1, 1, 2, 2, 3, 4]), r.pick([1, 1, 2, 2, 3, 4])] : [1, 1]));
  const maxH = Math.max(...factors.map((f) => f[0]));
  const maxV = Math.max(...factors.map((f) => f[1]));
  const mcusPerLine = Math.ceil(width / 8 / maxH);
  const mcusPerColumn = Math.ceil(height / 8 / maxV);
  const density = r.pick([0.2, 1, 4]);
  const components = factors.map(([h, v], i) => ({
    id: i + 1, h, v, last: 0,
    columns: Math.ceil(Math.ceil(width / 8) * h / maxH),
    rows: Math.ceil(Math.ceil(height / 8) * v / maxV),
    blocks: Array.from({ length: mcusPerColumn * v }, () => Array.from({ length: mcusPerLine * h }, () => randomBlock(r, density))),
  }));
  return { components, mcusPerLine, mcusPerColumn, progressive: r.chance(0.5) };
}

function writeJpeg(seed) {
  const r = rng(seed);
  const [width, height] = [r.int(1, 60), r.int(1, 60)];
  const frame = makeFrame(r, width, height);
  const { components, progressive } = frame;
  const count = components.length;
  const order = SYMBOLS.slice();
  for (let i = 255; i > 0; i--) { const j = r.int(0, i); [order[i], order[j]] = [order[j], order[i]]; }
  const place = order.reduce((m, s, i) => { m[s] = i; return m; }, []);
  const interval = r.chance(0.3) ? r.int(1, 9) : 0;
  const chunks = [Buffer.from([0xff, 0xd8])];
  const orientation = r.chance(0.5) ? r.int(0, 9) : undefined;
  if (orientation !== undefined) chunks.push(segment(0xe1, exifSegment(r, orientation)));
  if (count === 4 || r.chance(0.2)) chunks.push(segment(0xee, [...Buffer.from('Adobe'), 0, 100, 0, 0, 0, 0, r.int(0, 2)]));
  if (r.chance(0.2)) chunks.push(segment(0xfe, [...Buffer.from('a comment')]), Buffer.from([0xff, 0xff]));
  const wide = r.chance(0.2);
  const steps = Array.from({ length: 64 }, () => r.int(1, 30));
  chunks.push(segment(0xdb, wide ? [0x10, ...steps.flatMap(u16)] : [0, ...steps]));
  chunks.push(segment(progressive ? 0xc2 : r.pick([0xc0, 0xc1]),
    [8, ...u16(height), ...u16(width), count, ...components.flatMap((c) => [c.id, (c.h << 4) | c.v, 0])]));
  chunks.push(segment(0xc4, [...huffman(0, order), ...huffman(0x10, order)]));
  if (interval) chunks.push(segment(0xdd, u16(interval)));
  const all = components.map((_, i) => i);
  const baseline = { from: 0, to: 63, high: 0, low: 0 };
  const scans = progressive ? progressiveScans(r, count)
    : r.chance(0.2) ? all.map((i) => ({ parts: [i], ...baseline })) : [{ parts: all, ...baseline }];
  for (const scan of scans) chunks.push(writeScan(scan, frame, place, interval || Infinity));
  chunks.push(Buffer.from([0xff, 0xd9]));
  return { bytes: Buffer.concat(chunks), count, progressive, interval, orientation, width, height };
}

module.exports = { writeJpeg };
