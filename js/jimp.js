'use strict';
// Jimp, when the user has installed it. contourist reads PNG and JPEG files itself and needs
// Jimp only for other formats and for the files its own readers decline, so Jimp is not a
// dependency and is loaded the first time such a file comes.

const MISSING = 'contourist reads PNG and JPEG files itself. This input is neither, or it is damaged or unusual, '
  + 'and needs the jimp package: npm install --save-exact jimp@0.14.0';

let jimp;

function load() {
  if (jimp !== undefined) return jimp;
  let found;
  try {
    found = require('jimp');
  } catch (cause) {
    // A jimp that is there but lacks one of its own packages is a different fault.
    if (cause.code !== 'MODULE_NOT_FOUND' || !cause.message.includes("'jimp'")) throw cause;
    throw Object.assign(new Error(MISSING, { cause }), { code: 'ERR_JIMP_NOT_INSTALLED' });
  }
  if (typeof found.read !== 'function') {
    throw Object.assign(new Error(`${MISSING} (the jimp installed here has another interface)`), { code: 'ERR_JIMP_NOT_INSTALLED' });
  }
  jimp = found;
  return jimp;
}

/** Calls `done(err, image)` once, later, with what `Jimp.read(input)` gives. */
function readWithJimp(input, done) {
  let pending;
  try {
    pending = load().read(input);
  } catch (err) {
    pending = Promise.reject(err);
  }
  // Leave the promise chain before calling back, so an exception in the caller's code is an
  // ordinary uncaught exception rather than a rejection.
  pending.then(
    (image) => queueMicrotask(() => done(null, image)),
    (err) => queueMicrotask(() => done(err instanceof Error ? err : new Error(String(err)))),
  );
}

module.exports = { readWithJimp };
