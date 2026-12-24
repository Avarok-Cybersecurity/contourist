'use strict';
// Turns any accepted input into an RGBA bitmap. A Jimp instance is used synchronously, as is;
// everything else goes through Jimp.read and completes later. Decode failures are passed on.
const Jimp = require('jimp');

function isJimp(input) {
  return input instanceof Jimp;
}

/** Calls `done(err, image)` once: now for a Jimp instance, later for anything else. */
function decode(input, done) {
  if (isJimp(input)) {
    done(null, input);
    return;
  }
  let pending;
  try {
    pending = Jimp.read(input);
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

module.exports = { decode, isJimp };
