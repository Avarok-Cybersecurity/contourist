'use strict';
// Replays one golden case through the package: decode once with the package's Jimp, then call
// the recorded API. Returns {out} or {error: 'Class: message'}.
const fs = require('node:fs');
const path = require('node:path');
const Jimp = require('jimp');
const contourist = require('..');

const SPEC = path.join(__dirname, '..', 'docs', 'spec');

function readCases() {
  return fs.readFileSync(path.join(SPEC, 'golden', 'golden.jsonl'), 'utf8')
    .split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

const images = new Map();
async function image(rel) {
  if (!images.has(rel)) images.set(rel, await Jimp.read(path.join(SPEC, rel)));
  return images.get(rel);
}

function loaded(Ctor, options, img) {
  const instance = new Ctor(options);
  let failure = null;
  instance.loadImage(img, (err) => { failure = err; });
  if (failure) throw failure;
  return instance;
}

function call(c, img) {
  const [cls, method] = c.api.includes('.') ? c.api.split('.') : [c.api === 'trace' ? 'Potrace' : 'Posterizer', 'getSVG'];
  const instance = loaded(contourist[cls], c.options, img);
  return instance[method](...(c.args || []));
}

async function replay(c) {
  const img = await image(c.image);
  try {
    return { out: call(c, img) };
  } catch (err) {
    return { error: err.constructor.name + ': ' + err.message };
  }
}

module.exports = { readCases, replay, SPEC };
