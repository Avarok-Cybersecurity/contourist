'use strict';
// Turns any accepted input into an RGBA bitmap. An image that is already decoded, such as a Jimp
// instance, is used synchronously, as is; everything else completes later. PNG and JPEG files
// are read by the WebAssembly module; any other input, and any file it declines, goes to Jimp if
// that is installed (jimp.js). URLs are fetched by fetch-url.js. Decode failures are passed on.
const fs = require('node:fs');
const { types } = require('node:util');
const engine = require('./engine');
const { readWithJimp } = require('./jimp');
const { fetchBytes } = require('./fetch-url');

// The same test Jimp applies before reading a string as a file path.
const URL_PATTERN = /^(http|ftp)s?:\/\/./;

const isObject = (input) => input !== null && typeof input === 'object';

/** An image with its pixels: every version and copy of Jimp keeps them in `bitmap`. */
const isDecoded = (input) => isObject(input) && isObject(input.bitmap);

function fromBytes(bytes, original, done) {
  const image = engine.decodeFile(bytes);
  if (image === undefined) readWithJimp(original, done);
  else queueMicrotask(() => done(null, image));
}

// Jimp.read also accepts `{ url, headers }`; it is fetched here, like a URL string.
const isUrlObject = (input) => isObject(input) && typeof input.url === 'string';

function fromUrl(url, headers, done) {
  fetchBytes(url, headers, (err, bytes) => (err ? done(err) : fromBytes(bytes, bytes, done)));
}

/** Calls `done(err, image)` once: now for a decoded image, later for anything else. */
function decode(input, done) {
  if (isDecoded(input)) {
    done(null, input);
  } else if (Buffer.isBuffer(input)) {
    fromBytes(input, input, done);
  } else if (types.isAnyArrayBuffer(input)) {
    fromBytes(Buffer.from(input), input, done);
  } else if (typeof input === 'string' && URL_PATTERN.test(input)) {
    fromUrl(input, undefined, done);
  } else if (typeof input === 'string') {
    fs.readFile(input, (err, bytes) => (err ? done(err) : fromBytes(bytes, input, done)));
  } else if (isUrlObject(input)) {
    fromUrl(input.url, input.headers, done);
  } else {
    readWithJimp(input, done);
  }
}

module.exports = { decode, isDecoded };
