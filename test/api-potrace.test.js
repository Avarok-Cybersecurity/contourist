'use strict';
// The Potrace class and trace(): shape of the interface, parameters, errors and callbacks.
const test = require('node:test');
const assert = require('node:assert/strict');
const contourist = require('..');
const { image, pngBuffer, SQUARE } = require('./helpers');

const { Potrace } = contourist;
const SQUARE_D = 'M 1 2 C 1 2.550, 1.450 3, 2 3 C 2.550 3, 3 2.550, 3 2 C 3 1.450, 2.550 1, 2 1 C 1.450 1, 1 1.450, 1 2';

test('the module exports the four names, in order, with their arities', () => {
  assert.deepEqual(Object.keys(contourist), ['trace', 'posterize', 'Potrace', 'Posterizer']);
  assert.equal(contourist.trace.length, 3);
  assert.equal(contourist.posterize.length, 3);
  assert.equal(Potrace.length, 1);
});

test('instances have the six keys in order and no own constructor on the prototype', () => {
  const p = new Potrace();
  assert.deepEqual(Object.keys(p), ['_luminanceData', '_pathlist', '_imageLoadingIdentifier', '_imageLoaded', '_processed', '_params']);
  assert.equal(p.constructor, Object);
  assert.ok(p instanceof Potrace);
});

test('constants and prototype methods', () => {
  assert.equal(Potrace.THRESHOLD_AUTO, -1);
  assert.equal(Potrace.TURNPOLICY_MINORITY, 'minority');
  assert.equal(Potrace.COLOR_TRANSPARENT, 'transparent');
  const names = Object.getOwnPropertyNames(Potrace.prototype).map((k) => `${k}/${Potrace.prototype[k].length}`);
  assert.deepEqual(names, ['_bmToPathlist/0', '_processPath/0', '_validateParameters/1', '_processLoadedImage/1',
    'loadImage/2', 'setParameters/1', 'getPathTag/2', 'getSymbol/1', 'getSVG/0']);
});

test('defaults', () => {
  assert.deepEqual(new Potrace()._params, {
    turnPolicy: 'minority', turdSize: 2, alphaMax: 1, optCurve: true, optTolerance: 0.2, threshold: -1,
    blackOnWhite: true, color: 'auto', background: 'transparent', width: null, height: null,
  });
});

test('validation errors are exact and synchronous', () => {
  assert.throws(() => new Potrace({ turnPolicy: 'diagonal' }), { message: /^Bad turnPolicy value/ });
  for (const threshold of [-2, -0.5, 255.5, 256, NaN, Infinity, '128', true]) {
    assert.throws(() => new Potrace({ threshold }), { message: 'Bad threshold value. Expected to be an integer in range 0..255' });
  }
  for (const threshold of [-1, 0, 127.5, 255, null, undefined]) assert.doesNotThrow(() => new Potrace({ threshold }));
  assert.throws(() => new Potrace({ optCurve: 0 }), { message: "'optCurve' must be Boolean" });
  assert.throws(() => contourist.trace(SQUARE, { turnPolicy: 'x' }, () => assert.fail('called')), Error);
  assert.throws(() => new Potrace().setParameters(null), TypeError);
});

test('getSVG, getPathTag and getSymbol text', () => {
  const p = new Potrace({ color: '#00ff00', background: '#000080' });
  p.loadImage(image(SQUARE), () => {});
  assert.equal(p.getSVG(), '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4" viewBox="0 0 4 4" version="1.1">\n' +
    '\t<rect x="0" y="0" width="100%" height="100%" fill="#000080" />\n' +
    `\t<path d="${SQUARE_D}" stroke="none" fill="#00ff00" fill-rule="evenodd"/>\n</svg>`);
  assert.equal(p.getSymbol('s'), `<symbol viewBox="0 0 4 4" id="s"><path d="${SQUARE_D}" stroke="none" fill="" fill-rule="evenodd"/></symbol>`);
  assert.match(p.getPathTag(undefined), /fill="undefined"/);
  assert.match(p.getPathTag(), /fill="#00ff00"/);
  assert.match(p.getPathTag('red', 2), /d="M NaN NaN/);
});

test('width and height scale each axis and print as given', () => {
  const p = new Potrace({ width: '20', height: 4 });
  p.loadImage(image(SQUARE), () => {});
  assert.match(p.getSVG(), /width="20" height="4" viewBox="0 0 20 4"/);
  assert.match(p.getSVG(), /d="M 5 2 /);
});

test('methods before a load', () => {
  const p = new Potrace();
  assert.throws(() => p.getSVG(), { name: 'TypeError', message: "Cannot read properties of null (reading 'width')" });
  assert.throws(() => p.getSymbol('x'), TypeError);
  assert.throws(() => p.getPathTag(), { message: 'Image should be loaded first' });
});

test('a Jimp instance loads synchronously; a Buffer loads later', async () => {
  let sync = false;
  contourist.trace(image(SQUARE), (err, svg, instance) => { sync = !err && svg.includes(SQUARE_D) && instance instanceof Potrace; });
  assert.ok(sync);
  const buffer = await pngBuffer(SQUARE);
  let called = false;
  await new Promise((resolve) => {
    contourist.trace(buffer, {}, (err, svg) => { called = true; assert.equal(err, null); assert.match(svg, /M 1 2 /); resolve(); });
    assert.equal(called, false);
  });
});

test('a superseded load reports the documented error', async () => {
  const p = new Potrace();
  const buffer = await pngBuffer(SQUARE);
  const first = new Promise((resolve) => p.loadImage(buffer, resolve));
  const second = new Promise((resolve) => p.loadImage(buffer, resolve));
  assert.equal((await first).message, 'Another image was loaded instead');
  assert.equal(await second, null);
});

test('null and undefined thresholds compare like JavaScript', () => {
  const at = (threshold) => { const p = new Potrace({ threshold, turdSize: 0 }); p.loadImage(image(['#.', '..']), () => {}); return p.getPathTag(); };
  assert.equal(at(null), at(0));
  assert.equal(at(undefined), at(255));
});

test('the path list is built on the first render after a load or a parameter change', () => {
  const p = new Potrace();
  const calls = [];
  p._bmToPathlist = function () { calls.push('bm'); Potrace.prototype._bmToPathlist.call(this); };
  p._processPath = function () { calls.push('path'); Potrace.prototype._processPath.call(this); };
  p.loadImage(image(SQUARE), () => {});
  assert.deepEqual(calls, []);
  p.getSVG();
  p.getPathTag();
  assert.deepEqual(calls, ['bm', 'path']);
  p.setParameters({ color: 'red', background: 'blue', turdSize: 2 });
  p.getSVG();
  assert.deepEqual(calls, ['bm', 'path'], 'fill-only and unchanged values keep the paths');
  p.setParameters({ width: 8 });
  p.getSymbol('s');
  assert.deepEqual(calls, ['bm', 'path', 'bm', 'path']);
  p._processPath = () => calls.push('stub');
  p.setParameters({ turdSize: 0 });
  p.getSVG();
  p.getSVG();
  assert.deepEqual(calls.slice(4), ['bm', 'stub'], 'a render marks the paths built even when the hook does not');
});
