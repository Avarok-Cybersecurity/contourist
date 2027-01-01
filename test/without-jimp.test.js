'use strict';
// The package as npm installs it, with nothing beside it: PNG and JPEG files work, and any other
// input names the package to install.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const Jimp = require('jimp');
const here = require('..');

const ROOT = path.join(__dirname, '..');
const GOLDEN = path.join(ROOT, 'docs/spec/golden');

function installed(t, jimpSource) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'contourist-alone-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'node_modules/@avarok/contourist');
  fs.cpSync(path.join(ROOT, 'js'), path.join(target, 'js'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'package.json'), path.join(target, 'package.json'));
  if (jimpSource !== undefined) {
    fs.mkdirSync(path.join(dir, 'node_modules/jimp'));
    fs.writeFileSync(path.join(dir, 'node_modules/jimp/index.js'), jimpSource);
  }
  return createRequire(path.join(dir, 'index.js'))('@avarok/contourist');
}
const traced = (lib, input) => new Promise((resolve) => lib.trace(input, (err, svg) => resolve({ err, svg })));

test('no package is a dependency', () => {
  const manifest = require('../package.json');
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies', 'bundleDependencies']) assert.equal(manifest[field], undefined, field);
  assert.deepEqual(manifest.peerDependenciesMeta, { jimp: { optional: true } });
});

test('PNG and JPEG files trace to the same SVG without jimp', async (t) => {
  const alone = installed(t);
  for (const name of ['disc_r8.png', 'glyph_A_q90.jpg']) {
    const file = path.join(GOLDEN, name);
    const want = await traced(here, file);
    for (const input of [file, fs.readFileSync(file)]) {
      const got = await traced(alone, input);
      assert.equal(got.err, null, name);
      assert.equal(got.svg, want.svg, name);
    }
  }
});

test('other and damaged files name the package to install', async (t) => {
  const alone = installed(t);
  const bmp = await new Jimp(3, 2, 0x336699ff).getBufferAsync(Jimp.MIME_BMP);
  const cut = fs.readFileSync(path.join(GOLDEN, 'glyph_A_q90.jpg')).subarray(0, 300);
  for (const input of [bmp, cut, Buffer.from('not an image'), 42]) {
    const { err, svg } = await traced(alone, input);
    assert.equal(svg, undefined);
    assert.equal(err.code, 'ERR_JIMP_NOT_INSTALLED');
    assert.match(err.message, /npm install --save-exact jimp@0\.14\.0/);
    assert.equal(err.cause.code, 'MODULE_NOT_FOUND');
  }
});

test('a jimp with another interface, or one that is broken, is not mistaken for a missing one', async (t) => {
  const bmp = await new Jimp(3, 2, 0x336699ff).getBufferAsync(Jimp.MIME_BMP);
  const other = await traced(installed(t, 'exports.Jimp = { read() {} };'), bmp);
  assert.equal(other.err.code, 'ERR_JIMP_NOT_INSTALLED');
  assert.match(other.err.message, /another interface/);
  const broken = await traced(installed(t, 'require("a-package-jimp-lacks");'), bmp);
  assert.match(broken.err.message, /a-package-jimp-lacks/);
});
