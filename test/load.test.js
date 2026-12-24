'use strict';
// The fast decoding path gives Jimp's pixels for every corpus image, and leaves to Jimp the
// files it declines.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Jimp = require('jimp');
const { decode } = require('../js/load');
const { writePng, chunk } = require('../compat/decode/png-writer');

const GOLDEN = path.join(__dirname, '../docs/spec/golden');
const decodeAsync = (input) => new Promise((resolve) => decode(input, (err, image) => resolve({ err, image })));

test('every corpus image decodes to exactly the pixels Jimp gives', async () => {
  const files = fs.readdirSync(GOLDEN).filter((f) => /\.(png|jpg)$/.test(f));
  assert.ok(files.length > 50);
  for (const f of files) {
    const bytes = fs.readFileSync(path.join(GOLDEN, f));
    const want = (await Jimp.read(bytes)).bitmap;
    for (const input of [bytes, path.join(GOLDEN, f)]) {
      const { err, image } = await decodeAsync(input);
      assert.equal(err, null, f);
      assert.equal(image instanceof Jimp, false, `${f} took the fast path`);
      assert.deepEqual([image.bitmap.width, image.bitmap.height], [want.width, want.height], f);
      assert.ok(Buffer.compare(Buffer.from(image.bitmap.data), want.data) === 0, f);
    }
  }
});

test('PNGs of every colour type, depth and interlace decode to Jimp\'s pixels', async () => {
  for (let seed = 1; seed <= 300; seed++) {
    const png = writePng(seed);
    const want = (await Jimp.read(png.bytes)).bitmap;
    const { err, image } = await decodeAsync(png.bytes);
    assert.equal(err, null);
    assert.equal(image instanceof Jimp, false, `seed ${seed} took the fast path`);
    assert.ok(Buffer.compare(Buffer.from(image.bitmap.data), want.data) === 0, `seed ${seed}: colour type ${png.colorType}, depth ${png.depth}`);
  }
});

// Inserts a chunk right after IHDR (which ends at byte 33).
const withChunk = (png, type) => Buffer.concat([png.subarray(0, 33), chunk(type, Buffer.alloc(8)), png.subarray(33)]);

test('files the fast path declines still decode, through Jimp', async () => {
  const png = writePng(7).bytes;
  const corrupt = Buffer.from(png);
  corrupt[corrupt.length - 20] ^= 0xff;
  for (const [label, bytes] of [['unknown chunk', withChunk(png, 'zzZZ')], ['animated', withChunk(png, 'acTL')], ['bad CRC', corrupt]]) {
    const { err, image } = await decodeAsync(bytes);
    const viaJimp = await Jimp.read(bytes).then((img) => ({ img }), (e) => ({ e }));
    if (viaJimp.e) assert.equal(err && err.message, viaJimp.e.message, label);
    else assert.ok(image instanceof Jimp && Buffer.compare(image.bitmap.data, viaJimp.img.bitmap.data) === 0, label);
  }
});

test('a missing file reports the file system error', async () => {
  const { err } = await decodeAsync(path.join(GOLDEN, 'no-such-file.png'));
  assert.equal(err.code, 'ENOENT');
});
