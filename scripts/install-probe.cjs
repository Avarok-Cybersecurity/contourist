'use strict';
// Run by check-install.mjs inside a project that has just installed the package:
// node install-probe.cjs <alone|tested|other> <package>
const assert = require('node:assert/strict');
const { promisify } = require('node:util');
const { deflateSync, crc32 } = require('node:zlib');

const [kind, name] = process.argv.slice(2);
const SIZE = 8;
const black = (x, y) => x > 1 && x < 6 && y > 1 && y < 6;

function png() {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const length = Buffer.alloc(4);
    const crc = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.from([0, 0, 0, SIZE, 0, 0, 0, SIZE, 8, 0, 0, 0, 0]);
  const rows = Array.from({ length: SIZE }, (_, y) => [0, ...Array.from({ length: SIZE }, (__, x) => (black(x, y) ? 0 : 255))]);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.from(rows.flat()))), chunk('IEND', Buffer.alloc(0))]);
}

function bmp() {
  const head = Buffer.alloc(54);
  head.write('BM');
  head.writeUInt32LE(54 + SIZE * SIZE * 3, 2);
  head.writeUInt32LE(54, 10);
  head.writeUInt32LE(40, 14);
  head.writeInt32LE(SIZE, 18);
  head.writeInt32LE(SIZE, 22);
  head.writeUInt16LE(1, 26);
  head.writeUInt16LE(24, 28);
  const pixels = Array.from({ length: SIZE * SIZE }, (_, i) => Array(3).fill(black(i % SIZE, Math.floor(i / SIZE)) ? 0 : 255));
  return Buffer.concat([head, Buffer.from(pixels.flat())]);
}

async function main() {
  const trace = promisify(require(name).trace);
  const fromPng = await trace(png());
  assert.match(fromPng, /<path d="M/);
  if (kind === 'tested') {
    assert.equal(await trace(bmp()), fromPng);
    console.log('PNG and BMP files are traced');
    return;
  }
  const error = await trace(bmp()).then(() => undefined, (e) => e);
  assert.equal(error?.code, 'ERR_JIMP_NOT_INSTALLED');
  assert.match(error.message, /npm install --save-exact jimp@/);
  console.log(`PNG files are traced; BMP says: ${error.message}`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
