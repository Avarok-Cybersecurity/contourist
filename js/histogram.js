'use strict';
// Luminance histogram with the statistics and threshold searches the Posterizer uses.
const engine = require('./engine');

const MODES = { MODE_LUMINANCE: 'luminance', MODE_R: 'r', MODE_G: 'g', MODE_B: 'b' };
const CHANNEL = { r: 0, g: 1, b: 2 };

function Histogram(imageSource, mode) {
  this.data = null;
  this.pixels = 0;
  this._sortedIndexes = null;
  this._cachedStats = {};
  this._lookupTableH = null;
  if (typeof imageSource === 'number') {
    this.data = this._createArray(imageSource);
    this.pixels = imageSource;
  } else if (imageSource && imageSource.bitmap && imageSource.bitmap.data) {
    this._collectValuesJimp(imageSource, mode);
  } else if (imageSource && imageSource.data instanceof Uint8Array && typeof imageSource.width === 'number') {
    this._collectValuesBitmap(imageSource);
  } else {
    throw new Error('Unsupported image source');
  }
}

Object.assign(Histogram, MODES);

function range(a, b) {
  const lo = typeof a === 'number' ? Math.min(255, Math.max(0, Math.round(a))) : 0;
  const hi = typeof b === 'number' ? Math.min(255, Math.max(0, Math.round(b))) : 255;
  if (lo > hi) throw new Error('Invalid range "' + lo + '...' + hi + '"');
  return [lo, hi];
}

Histogram.prototype = {
  _createArray(colorDepth) {
    const ArrayType = colorDepth < 256 ? Uint8Array : colorDepth < 65536 ? Uint16Array : Uint32Array;
    this.pixels = colorDepth;
    return new ArrayType(256);
  },
  _collectValuesJimp(source, mode) {
    const { data, width, height } = source.bitmap;
    this.data = this._createArray(width * height);
    const channel = CHANNEL[mode];
    for (let i = 0; i < data.length; i += 4) {
      const value = channel === undefined
        ? Math.round(0.2126 * data[i] + 0.7153 * data[i + 1] + 0.0721 * data[i + 2])
        : data[i + channel];
      this.data[value]++;
    }
  },
  _collectValuesBitmap(source) {
    this.data = this._createArray(source.size);
    this.data.set(engine.histogramOf(source.data));
  },
  _getSortedIndexes(refresh) {
    if (refresh || !this._sortedIndexes) {
      const counts = this.data;
      this._sortedIndexes = Array.from({ length: 256 }, (_, i) => i)
        .sort((a, b) => counts[a] - counts[b] || a - b);
    }
    return this._sortedIndexes;
  },
  _counts() {
    return Float64Array.from(this.data);
  },
  _thresholdingBuildLookupTable() {
    if (!this._lookupTableH) this._lookupTableH = engine.scoreTable(this._counts(), this.pixels);
    return this._lookupTableH;
  },
  multilevelThresholding(amount, levelMin, levelMax) {
    const [lo, hi] = range(levelMin, levelMax);
    const k = Math.ceil(amount);
    if (!(k > 0)) return [];
    return engine.multilevel(this._counts(), this.pixels, Math.min(k, 255), lo + 1, hi);
  },
  autoThreshold(levelMin, levelMax) {
    const value = this.multilevelThresholding(1, levelMin, levelMax);
    return value.length ? value[0] : null;
  },
  getDominantColor(min, max, tolerance) {
    const [lo, hi] = range(min, max);
    const width = lo === hi ? 0 : tolerance || 1;
    const below = Math.floor(width / 2);
    const above = Math.max(width - 1, 0);
    const counts = this.data;
    let best = -1;
    let bestSum = 0;
    for (let c = lo; c <= hi; c++) {
      let sum = 0;
      for (let v = Math.max(0, c - below); v <= Math.min(255, c + above); v++) sum += counts[v];
      if (sum > bestSum || (sum === bestSum && best !== -1 && counts[c] > counts[best])) {
        best = c;
        bestSum = sum;
      }
    }
    return bestSum > 0 ? best : -1;
  },
  getStats(levelMin, levelMax, refresh) {
    const [lo, hi] = range(levelMin, levelMax);
    const key = lo + '-' + hi;
    if (!refresh && this._cachedStats[key]) return this._cachedStats[key];
    const counts = this.data;
    let pixels = 0, sum = 0, unique = 0, peak = 0;
    for (let v = lo; v <= hi; v++) {
      const n = counts[v];
      pixels += n;
      sum += v * n;
      if (n > 0) unique++;
      if (n > peak) peak = n;
    }
    const mean = sum / pixels;
    let squares = 0;
    for (let v = lo; v <= hi; v++) squares += counts[v] * (v - mean) * (v - mean);
    let median = lo;
    const half = Math.floor(pixels / 2);
    let running = 0;
    for (const v of this._getSortedIndexes()) {
      if (v < lo || v > hi) continue;
      running += counts[v];
      if (running >= half) { median = v; break; }
    }
    const stats = {
      levels: { mean, median, stdDev: Math.sqrt(squares / pixels), unique },
      pixelsPerLevel: { mean: pixels / (hi - lo), median: pixels / unique, peak },
      pixels,
    };
    this._cachedStats[key] = stats;
    return stats;
  },
};

module.exports = Histogram;
