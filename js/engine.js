'use strict';
// The core with potrace's options: names become codes, and values are coerced as potrace does.
const zlib = require('node:zlib');
const wasm = require('./wasm');
const { TURN_POLICIES } = require('./options');

// Any value outside the six policies decomposes like 'left'.
function turnPolicyCode(policy) {
  const i = TURN_POLICIES.indexOf(policy);
  return i === -1 ? TURN_POLICIES.indexOf('left') : i;
}

/**
 * Path data of a luminance bitmap at an explicit threshold. Numeric options are coerced the
 * way JavaScript's relational operators coerce them; `undefined` becomes NaN.
 */
function pathData(bitmap, params, threshold, sx, sy) {
  return wasm.pathData(
    bitmap.data, bitmap.width, bitmap.height,
    turnPolicyCode(params.turnPolicy),
    Number(params.turdSize), Number(params.alphaMax), Number(Boolean(params.optCurve)),
    Number(params.optTolerance), Number(threshold), Number(Boolean(params.blackOnWhite)),
    Number(sx), Number(sy));
}

/** The inflated stream, or undefined when it is damaged or longer than the image needs. */
function inflate(stream, length) {
  try {
    return zlib.inflateSync(stream, { maxOutputLength: length });
  } catch {
    return undefined;
  }
}

const isPng = (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

/** `{ bitmap: { width, height, data } }` for a PNG or JPEG file read here, else undefined. */
function decodeFile(bytes) {
  let bitmap;
  if (isPng(bytes)) bitmap = wasm.decodePng(bytes, inflate);
  else if (isJpeg(bytes)) bitmap = wasm.decodeJpeg(bytes);
  return bitmap && { bitmap };
}

module.exports = {
  pathData,
  decodeFile,
  luminanceOfRgba: wasm.luminanceOfRgba,
  histogramOf: wasm.histogramOf,
  autoThreshold: wasm.autoThreshold,
  multilevel: wasm.multilevel,
  scoreTable: wasm.scoreTable,
};
