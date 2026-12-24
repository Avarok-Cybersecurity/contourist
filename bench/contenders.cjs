'use strict';
// The two libraries the benchmark compares, each with the Jimp copy it decodes with.
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.join(__dirname, '..');
const fromOracle = createRequire(path.join(root, 'compat/oracle/package.json'));
const fromHere = createRequire(path.join(root, 'package.json'));

const CONTENDERS = {
  contourist: () => ({ lib: require(root), Jimp: fromHere('jimp'), version: fromHere('./package.json').version }),
  potrace: () => ({ lib: fromOracle('potrace'), Jimp: fromOracle('jimp'), version: fromOracle('potrace/package.json').version }),
};

function load(name) {
  const make = CONTENDERS[name];
  if (!make) throw new Error(`unknown contender ${name}`);
  return make();
}

module.exports = { CONTENDERS, load };
