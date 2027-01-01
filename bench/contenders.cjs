'use strict';
// The libraries the benchmark compares, each with the Jimp copy that decodes its `decoded` input.
// The last release comes from bench/released (npm ci --prefix bench/released).
const path = require('node:path');
const { createRequire } = require('node:module');

const root = path.join(__dirname, '..');
const fromOracle = createRequire(path.join(root, 'compat/oracle/package.json'));
const fromReleased = createRequire(path.join(__dirname, 'released/package.json'));
const fromHere = createRequire(path.join(root, 'package.json'));

const CONTENDERS = {
  contourist: () => ({ lib: require(root), Jimp: fromHere('jimp'), version: fromHere('./package.json').version }),
  'contourist-released': () => ({ lib: fromReleased('@avarok/contourist'), Jimp: fromReleased('jimp'), version: fromReleased('@avarok/contourist/package.json').version }),
  potrace: () => ({ lib: fromOracle('potrace'), Jimp: fromOracle('jimp'), version: fromOracle('potrace/package.json').version }),
};

function load(name) {
  const make = CONTENDERS[name];
  if (!make) throw new Error(`unknown contender ${name}`);
  return make();
}

module.exports = { CONTENDERS, load };
