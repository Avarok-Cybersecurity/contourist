'use strict';
// Renders an image description from cases.js to PNG or JPEG bytes with Jimp.
const Jimp = require('jimp');
const { rng } = require('./cases');

function pixelFn(spec, r) {
  const { w, h } = spec;
  switch (spec.kind) {
    case 'noise': {
      const density = r.next();
      return () => (r.next() < density ? r.int(0, 80) : r.int(170, 255));
    }
    case 'sparse':
      return () => (r.next() < 0.08 ? 0 : 255);
    case 'gradient': {
      const [ax, ay] = [r.next() * 2 - 1, r.next() * 2 - 1];
      return (x, y) => Math.max(0, Math.min(255, Math.round(128 + 127 * (ax * (2 * x / w - 1) + ay * (2 * y / h - 1)))));
    }
    case 'bands': {
      const period = r.int(2, 9);
      return (x, y) => ((Math.floor((x + y) / period) % 4) * 85);
    }
    default: {
      const blobs = Array.from({ length: r.int(1, 6) }, () => ({
        x: r.next() * w, y: r.next() * h, rad: 1 + r.next() * Math.max(w, h) / 3, v: r.int(0, 255),
      }));
      return (x, y) => {
        let v = 255;
        for (const b of blobs) if ((x - b.x) ** 2 + (y - b.y) ** 2 <= b.rad ** 2) v = b.v;
        return v;
      };
    }
  }
}

async function render(spec) {
  const r = rng(spec.seed);
  const level = pixelFn(spec, r);
  const img = new Jimp(spec.w, spec.h, 0xffffffff);
  const data = img.bitmap.data;
  for (let y = 0; y < spec.h; y++) {
    for (let x = 0; x < spec.w; x++) {
      const v = level(x, y);
      const i = 4 * (y * spec.w + x);
      const tint = spec.colour ? r.int(-40, 40) : 0;
      data[i] = Math.max(0, Math.min(255, v + tint));
      data[i + 1] = v;
      data[i + 2] = Math.max(0, Math.min(255, v - tint));
      data[i + 3] = spec.alpha ? r.int(0, 255) : 255;
    }
  }
  if (spec.format === 'jpeg') return img.quality(spec.quality).getBufferAsync(Jimp.MIME_JPEG);
  return img.getBufferAsync(Jimp.MIME_PNG);
}

module.exports = { render };
