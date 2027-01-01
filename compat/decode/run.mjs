// The decode differential test: --count random files of each kind (default 3000) from --seed,
// decoded by contourist and by Jimp 0.14. The kinds are PNG and JPEG files with every feature
// the writers beside this file know, and the same files damaged. Fails on any pixel that
// differs, on any file only contourist reads, and on any undamaged file only Jimp reads.
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const require = createRequire(import.meta.url);
const Jimp = require('jimp');
const engine = require('../../js/engine.js');
const { writePng } = require('./png-writer.js');
const { writeJpeg } = require('./jpeg-writer.js');
const { rng } = require('../differential/cases.js');

const { values } = parseArgs({ options: { count: { type: 'string' }, seed: { type: 'string' } } });
// Defaults: enough files to cover each kind and combination many times.
const count = values.count === undefined ? 3000 : Number(values.count);
const first = values.seed === undefined ? 1 : Number(values.seed);

/** The file with up to three bytes changed and, now and then, its end missing. */
function damage(seed, bytes) {
  const r = rng(seed + 2 ** 20);
  const copy = Buffer.from(bytes);
  for (let i = r.int(1, 3); i > 0; i--) copy[r.int(2, copy.length - 1)] = r.int(0, 255);
  return r.chance(0.1) ? copy.subarray(0, r.int(3, copy.length)) : copy;
}

async function compare(kind, write) {
  const tally = { kind, files: count, same: 0, neither: 0, onlyJimp: [], differ: [] };
  for (let seed = first; seed < first + count; seed++) {
    const bytes = write(seed);
    const want = await Jimp.read(bytes).then((image) => image.bitmap, () => undefined);
    const got = engine.decodeFile(bytes)?.bitmap;
    if (got === undefined && want === undefined) tally.neither++;
    else if (got === undefined) tally.onlyJimp.push(seed);
    else if (want !== undefined && got.width === want.width && got.height === want.height && Buffer.compare(got.data, want.data) === 0) tally.same++;
    else tally.differ.push(seed);
  }
  const { onlyJimp, differ } = tally;
  console.log(JSON.stringify({ ...tally, onlyJimp: onlyJimp.length, differ: differ.length, differSeeds: differ.slice(0, 20) }));
  return tally;
}

const KINDS = [
  ['png', (seed) => writePng(seed).bytes, false],
  ['jpeg', (seed) => writeJpeg(seed).bytes, false],
  ['damaged png', (seed) => damage(seed, writePng(seed).bytes), true],
  ['damaged jpeg', (seed) => damage(seed, writeJpeg(seed).bytes), true],
];
for (const [kind, write, damaged] of KINDS) {
  const { onlyJimp, differ } = await compare(kind, write);
  if (differ.length > 0 || (onlyJimp.length > 0 && !damaged)) process.exitCode = 1;
}
