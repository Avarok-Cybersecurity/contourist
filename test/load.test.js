'use strict';
// The PNG and JPEG readers give Jimp's pixels, and leave to Jimp the files they decline.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Jimp = require('jimp');
const { decode } = require('../js/load');
const { writePng, chunk } = require('../compat/decode/png-writer');
const { writeJpeg } = require('../compat/decode/jpeg-writer');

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
      assert.equal(image instanceof Jimp, false, `${f} was read without Jimp`);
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
    assert.equal(image instanceof Jimp, false, `seed ${seed} was read without Jimp`);
    assert.ok(Buffer.compare(Buffer.from(image.bitmap.data), want.data) === 0, `seed ${seed}: colour type ${png.colorType}, depth ${png.depth}`);
  }
});

test('JPEGs of every kind, sampling and EXIF orientation decode to Jimp\'s pixels', async () => {
  let compared = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const { bytes } = writeJpeg(seed);
    const want = await Jimp.read(bytes).then((image) => image.bitmap, () => undefined);
    const { err, image } = await decodeAsync(bytes);
    if (want === undefined) { assert.ok(err, `seed ${seed}: an error, as from Jimp`); continue; }
    compared++;
    assert.equal(image instanceof Jimp, false, `seed ${seed} was read without Jimp`);
    assert.deepEqual([image.bitmap.width, image.bitmap.height], [want.width, want.height], `seed ${seed}`);
    assert.ok(Buffer.compare(image.bitmap.data, want.data) === 0, `seed ${seed}`);
  }
  assert.ok(compared > 250);
});

test('an ArrayBuffer and an image decoded elsewhere give the same pixels as the file', async () => {
  const { bytes } = writePng(7);
  const want = (await Jimp.read(bytes)).bitmap;
  const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
  assert.ok(Buffer.compare((await decodeAsync(buffer)).image.bitmap.data, want.data) === 0);
  const decoded = { bitmap: { width: want.width, height: want.height, data: want.data } };
  assert.equal((await decodeAsync(decoded)).image, decoded);
});

// Inserts a chunk right after IHDR (which ends at byte 33).
const withChunk = (png, type) => Buffer.concat([png.subarray(0, 33), chunk(type, Buffer.alloc(8)), png.subarray(33)]);

test('a chunk that a reader may ignore does not stop the PNG reader', async () => {
  const png = writePng(7).bytes;
  const { image } = await decodeAsync(withChunk(png, 'zzZZ'));
  assert.equal(image instanceof Jimp, false);
  assert.ok(Buffer.compare(image.bitmap.data, (await Jimp.read(png)).bitmap.data) === 0);
});

test('files the readers decline still decode, or fail, through Jimp', async () => {
  const png = writePng(7).bytes;
  const corrupt = Buffer.from(png);
  corrupt[corrupt.length - 20] ^= 0xff;
  for (const [label, bytes] of [['bmp', await new Jimp(3, 2, 0x336699ff).getBufferAsync(Jimp.MIME_BMP)], ['unknown chunk', withChunk(png, 'ZzZZ')], ['animated', withChunk(png, 'acTL')], ['bad CRC', corrupt]]) {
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
