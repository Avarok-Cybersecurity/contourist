'use strict';
// Turns any accepted input into an RGBA bitmap. A Jimp instance is used synchronously, as is;
// everything else completes later. PNG files the WebAssembly decoder is verified on, and JPEG
// files Jimp would not rotate, skip Jimp's wrapper; any other input, and any file the fast path
// declines, goes through Jimp.read. URLs are fetched by fetch-url.js, not by Jimp. Decode failures
// are passed on.
const fs = require('node:fs');
const Jimp = require('jimp');
const engine = require('./engine');
const { decodeJpeg } = require('./jimp-decoders');
const { fetchBytes } = require('./fetch-url');

const isPng = (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
const isJpeg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

// The same test Jimp applies before reading a string as a file path.
const URL_PATTERN = /^(http|ftp)s?:\/\/./;

function isJimp(input) {
  return input instanceof Jimp;
}

function viaJimp(input, done) {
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

function fromBytes(bytes, original, done) {
  let image;
  if (isPng(bytes)) image = engine.decodeFast(bytes);
  else if (isJpeg(bytes)) image = decodeJpeg(bytes);
  if (image === undefined) viaJimp(original, done);
  else queueMicrotask(() => done(null, image));
}

// Jimp.read also accepts `{ url, headers }`; it is fetched here, like a URL string.
const isUrlObject = (input) => input !== null && typeof input === 'object' && typeof input.url === 'string';

function fromUrl(url, headers, done) {
  fetchBytes(url, headers, (err, bytes) => (err ? done(err) : fromBytes(bytes, bytes, done)));
}

/** Calls `done(err, image)` once: now for a Jimp instance, later for anything else. */
function decode(input, done) {
  if (isJimp(input)) {
    done(null, input);
  } else if (Buffer.isBuffer(input)) {
    fromBytes(input, input, done);
  } else if (typeof input === 'string' && URL_PATTERN.test(input)) {
    fromUrl(input, undefined, done);
  } else if (typeof input === 'string') {
    fs.readFile(input, (err, bytes) => (err ? done(err) : fromBytes(bytes, input, done)));
  } else if (isUrlObject(input)) {
    fromUrl(input.url, input.headers, done);
  } else {
    viaJimp(input, done);
  }
}

module.exports = { decode, isJimp };
