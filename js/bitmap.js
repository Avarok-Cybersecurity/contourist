'use strict';
// The luminance image of a loaded picture: one byte per pixel, row-major.
const Histogram = require('./histogram');

function Bitmap(width, height) {
  this._histogram = null;
  this.width = width | 0;
  this.height = height | 0;
  this.size = this.width * this.height;
  this.arrayBuffer = new ArrayBuffer(this.size);
  this.data = new Uint8Array(this.arrayBuffer);
}

Bitmap.prototype = {
  getValueAt(x, y) {
    const index = typeof x === 'number' && typeof y !== 'number' ? x : this.pointToIndex(x, y);
    return this.data[index];
  },
  indexToPoint(index) {
    return { x: index % this.width, y: Math.floor(index / this.width) };
  },
  pointToIndex(x, y) {
    if (!(x >= 0 && y >= 0 && x < this.width && y < this.height)) return -1;
    return this.width * y + x;
  },
  copy() {
    const copy = new Bitmap(this.width, this.height);
    copy.data.set(this.data);
    return copy;
  },
  histogram() {
    if (!this._histogram) this._histogram = new Histogram(this);
    return this._histogram;
  },
};

module.exports = Bitmap;
