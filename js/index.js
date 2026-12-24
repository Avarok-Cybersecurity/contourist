'use strict';
// contourist: the potrace 2.1.8 interface, traced by a Rust core compiled to WebAssembly.
const Potrace = require('./potrace');
const Posterizer = require('./posterizer');

function run(Ctor, file, options, cb) {
  if (typeof options === 'function') {
    cb = options;
    options = undefined;
  }
  const instance = new Ctor(options);
  instance.loadImage(file, function onLoad(err) {
    if (err) return cb(err);
    cb(null, instance.getSVG(), instance);
  });
}

function trace(file, options, cb) {
  run(Potrace, file, options, cb);
}

function posterize(file, options, cb) {
  run(Posterizer, file, options, cb);
}

module.exports = { trace, posterize, Potrace, Posterizer };
