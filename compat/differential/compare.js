'use strict';
// Runs one case through potrace (black box, from compat/oracle) and contourist, and says
// whether the outputs are byte-identical. A mismatch is classed "opticurve" when the two agree
// once curve optimisation is turned off, and "other" otherwise.
const path = require('node:path');
const { createRequire } = require('node:module');
const contourist = require('../..');
const { render } = require('./images');

const oracle = createRequire(path.join(__dirname, '../oracle/package.json'))('potrace');

// Through the classes rather than trace()/posterize(), so that a render that throws (as
// fillStrategy 'spread' does) is caught here instead of escaping from a load callback.
function run(lib, api, input, options) {
  const Class = api === 'trace' ? lib.Potrace : lib.Posterizer;
  return new Promise((resolve) => {
    let instance;
    try {
      instance = new Class(options);
    } catch (err) {
      resolve(`throws: ${err.message}`);
      return;
    }
    instance.loadImage(input, (err) => {
      if (err) return resolve(`error: ${err.message}`);
      try {
        resolve(instance.getSVG());
      } catch (e) {
        resolve(`throws: ${e.message}`);
      }
    });
  });
}

async function compare(c) {
  const input = await render(c.image);
  const [want, got] = await Promise.all([run(oracle, c.api, input, c.options), run(contourist, c.api, input, c.options)]);
  if (want === got) return { seed: c.seed, same: true };
  const flat = { ...c.options, optCurve: false };
  const [wantFlat, gotFlat] = await Promise.all([run(oracle, c.api, input, flat), run(contourist, c.api, input, flat)]);
  return { seed: c.seed, same: false, kind: wantFlat === gotFlat ? 'opticurve' : 'other' };
}

module.exports = { compare };
