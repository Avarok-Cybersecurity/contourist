// The decode differential test: --count random PNG files (default 3000) from --seed, of every
// colour type, bit depth and interlace method, decoded by contourist's fast path and by Jimp
// 0.14. Fails unless every file the fast path accepts gives byte-identical RGBA.
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const require = createRequire(import.meta.url);
const Jimp = require('jimp');
const engine = require('../../js/engine.js');
const { writePng } = require('./png-writer.js');

const { values } = parseArgs({ options: { count: { type: 'string' }, seed: { type: 'string' } } });
// Defaults: enough files to cover each colour type, depth and chunk combination many times.
const count = values.count === undefined ? 3000 : Number(values.count);
const first = values.seed === undefined ? 1 : Number(values.seed);
let same = 0;
let declined = 0;
const differ = [];
for (let seed = first; seed < first + count; seed++) {
  const png = writePng(seed);
  const want = (await Jimp.read(png.bytes)).bitmap;
  const got = engine.decodeFast(png.bytes);
  if (got === undefined) declined++;
  else if (got.bitmap.width === want.width && got.bitmap.height === want.height && Buffer.compare(got.bitmap.data, want.data) === 0) same++;
  else differ.push(seed);
}
console.log(JSON.stringify({ files: count, same, declined, differ: differ.length, differSeeds: differ.slice(0, 20) }));
if (differ.length > 0 || declined > 0) process.exitCode = 1;
