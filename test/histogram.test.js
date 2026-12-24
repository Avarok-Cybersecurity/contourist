'use strict';
// The histogram class the upstream suite constructs directly (exposed as Histogram on the
// Posterizer's luminance data, and from js/histogram.js).
const test = require('node:test');
const assert = require('node:assert/strict');
const Jimp = require('jimp');
const Histogram = require('../js/histogram');

function withCounts(pairs) {
  const h = new Histogram(0);
  for (const [v, n] of pairs) { h.data[v] += n; h.pixels += n; }
  return h;
}

test('construction', () => {
  assert.deepEqual([Histogram.MODE_LUMINANCE, Histogram.MODE_R, Histogram.MODE_G, Histogram.MODE_B], ['luminance', 'r', 'g', 'b']);
  assert.equal(Histogram.length, 2);
  assert.throws(() => new Histogram(), { message: 'Unsupported image source' });
  assert.throws(() => new Histogram('5'), { message: 'Unsupported image source' });
  assert.equal(new Histogram(5).data.constructor, Uint8Array);
  assert.equal(new Histogram(1e7).data.constructor, Uint32Array);
  const img = new Jimp(2, 1, 0x00000000);
  img.bitmap.data.set([10, 200, 30, 77, 255, 0, 0, 128]);
  const nonzero = (h) => [...h.data.entries()].filter(([, c]) => c);
  assert.deepEqual(nonzero(new Histogram(img, 'luminance')), [[54, 1], [147, 1]]);
  assert.deepEqual(nonzero(new Histogram(img, 'g')), [[0, 1], [200, 1]]);
});

test('statistics of a range', () => {
  const h = withCounts([[0, 3], [10, 2], [11, 5]]);
  assert.deepEqual(h.getStats(), { levels: { mean: 7.5, median: 0, stdDev: 4.924428900898052, unique: 3 },
    pixelsPerLevel: { mean: 10 / 255, median: 10 / 3, peak: 5 }, pixels: 10 });
  assert.equal(h.getStats(2.5, 20.7).pixelsPerLevel.mean, 7 / 18);
  assert.equal(h.getStats(100, 120).levels.median, 100);
  assert.throws(() => h.getStats(20, 10), { message: 'Invalid range "20...10"' });
});

test('thresholds', () => {
  const h = withCounts([[0, 3], [10, 2], [11, 5]]);
  assert.equal(h.autoThreshold(), 10);
  assert.equal(h.autoThreshold(11, 11), null);
  assert.deepEqual(h.multilevelThresholding(3, 0, 255), [1, 2, 10]);
  assert.deepEqual(h.multilevelThresholding(), []);
  const table = h._thresholdingBuildLookupTable();
  assert.equal(table.length, 65536);
  assert.equal(table[1 * 256 + 10], 20);
});

test('dominant colour windows', () => {
  const h = withCounts([[10, 5], [14, 3], [15, 3], [16, 3]]);
  assert.deepEqual([h.getDominantColor(0, 255), h.getDominantColor(0, 255, 3), h.getDominantColor(0, 255, 5)], [10, 14, 12]);
  assert.equal(h.getDominantColor(100, 120), -1);
  assert.equal(withCounts([[2, 5]]).getDominantColor(6, 6, 10), -1);
});
