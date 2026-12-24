'use strict';
// The WebAssembly core, instantiated synchronously once per process or worker.
const wasm = require('./wasm/contourist_wasm.js');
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
  return wasm.path_data(
    bitmap.data, bitmap.width, bitmap.height,
    turnPolicyCode(params.turnPolicy),
    Number(params.turdSize), Number(params.alphaMax), Boolean(params.optCurve),
    Number(params.optTolerance), Number(threshold), Boolean(params.blackOnWhite),
    Number(sx), Number(sy));
}

/** `{ bitmap: { width, height, data } }` for a file the fast decoder accepts, else undefined. */
function decodeFast(bytes) {
  const image = wasm.decode_png(bytes);
  if (image === undefined) return undefined;
  const bitmap = { width: image.width, height: image.height, data: Buffer.from(image.take_data().buffer) };
  image.free();
  return { bitmap };
}

module.exports = {
  pathData,
  decodeFast,
  luminanceOfRgba: (rgba) => wasm.luminance_of_rgba(rgba),
  histogramOf: (levels) => wasm.histogram_of(levels),
  autoThreshold: (counts, total) => wasm.auto_threshold(counts, total),
  multilevel: (counts, total, k, lo, hi) => Array.from(wasm.multilevel_thresholds(counts, total, k, lo, hi)),
  scoreTable: (counts, total) => wasm.score_table(counts, total),
};
