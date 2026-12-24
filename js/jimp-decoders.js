'use strict';
// The decoders Jimp 0.14 itself calls, loaded from where Jimp loads them so they are the very
// same copies, for reading JPEG files without Jimp's wrapper. When they cannot be found (an
// unusual install), `available` is false and every file goes through Jimp.
const { createRequire } = require('node:module');

function load() {
  try {
    const fromJpegPlugin = createRequire(require.resolve('@jimp/jpeg'));
    const fromCore = createRequire(require.resolve('@jimp/core'));
    return { jpeg: fromJpegPlugin('jpeg-js'), exif: fromCore('exif-parser') };
  } catch {
    return null;
  }
}

const decoders = load();

/** Jimp's EXIF orientation of a file: the tag's value, or 1 when absent or unreadable. */
function exifOrientation(bytes) {
  try {
    const parsed = decoders.exif.create(bytes).parse();
    return (parsed && parsed.tags && parsed.tags.Orientation) || 1;
  } catch {
    return 1;
  }
}

/**
 * `{ bitmap }` for a JPEG Jimp would decode without rotating it, else undefined (a rotated
 * or undecodable file is left to Jimp, which reports or rotates it its own way).
 */
function decodeJpeg(bytes) {
  if (decoders === null || exifOrientation(bytes) >= 2) return undefined;
  try {
    const { width, height, data } = decoders.jpeg.decode(bytes);
    return { bitmap: { width, height, data } };
  } catch {
    return undefined;
  }
}

module.exports = { available: decoders !== null, decodeJpeg };
