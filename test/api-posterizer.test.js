'use strict';
// The Posterizer class and posterize(): interface, steps validation, stops and layer output.
const test = require('node:test');
const assert = require('node:assert/strict');
const Jimp = require('jimp');
const { Posterizer, posterize } = require('..');

// 12x4, white with 2x2 squares of luminance 40, 120 and 200 at x = 1, 5 and 9.
function pzex() {
  const img = new Jimp(12, 4, 0xffffffff);
  for (const [x0, v] of [[1, 40], [5, 120], [9, 200]]) {
    for (const [dx, dy] of [[0, 1], [1, 1], [0, 2], [1, 2]]) img.setPixelColor(Jimp.rgbaToInt(v, v, v, 255), x0 + dx, dy);
  }
  return img;
}

function loaded(options) {
  const p = new Posterizer(options);
  p.loadImage(pzex(), () => {});
  return p;
}

test('interface shape', () => {
  const p = new Posterizer();
  assert.deepEqual(Object.keys(p), ['_potrace', '_calculatedThreshold', '_params']);
  assert.equal(Object.getOwnPropertyNames(Posterizer).length, 19);
  assert.equal(Posterizer.FILL_DOMINANT, 'dominant');
  assert.equal(Posterizer.prototype.getPathTag, undefined);
  assert.deepEqual(p._params, { threshold: -1, blackOnWhite: true, steps: -1, background: 'transparent', fillStrategy: 'dominant', rangeDistribution: 'auto' });
  assert.doesNotThrow(() => p.setParameters(null));
});

test('steps validation', () => {
  for (const steps of [1, 2.5, 255, 0, null, undefined, NaN, [], [1, 'x']]) assert.doesNotThrow(() => new Posterizer({ steps }));
  for (const steps of [-1, -0.5, 0.5, 255.5, 256, Infinity, true, '3']) {
    assert.throws(() => new Posterizer({ steps }), { message: "Bad 'steps' value" });
  }
  assert.throws(() => new Posterizer({ turnPolicy: 'x' }), { message: /^Bad turnPolicy value/ });
});

test('automatic stops and threshold', () => {
  const p = loaded();
  assert.equal(p._paramThreshold(), 120);
  assert.deepEqual(p._getRanges().map((s) => s.value), [200, 120, 40, 1]);
});

test('equal and array stops', () => {
  const equal = loaded({ steps: 3, threshold: 220, rangeDistribution: 'equal' });
  assert.deepEqual(equal._getRanges().map((s) => s.value.toFixed(2)), ['220.00', '146.67', '73.33']);
  assert.deepEqual(loaded({ steps: [100, 180], threshold: 250 })._getRanges().map((s) => s.value), [250, 180, 100]);
  assert.deepEqual(loaded({ steps: [40, 80, 160], blackOnWhite: false, threshold: 20 })._getRanges().map((s) => s.value), [40, 80, 160]);
  assert.deepEqual(loaded({ steps: [], threshold: 150 })._getRanges().map((s) => s.value), [150]);
  assert.deepEqual(loaded({ steps: 2.5, threshold: 200, rangeDistribution: 'equal' })._getRanges().map((s) => s.value), [200, 120]);
});

test('equal stops at the ends of the scale: no layers, or stops that collide', () => {
  assert.deepEqual(loaded({ steps: 3, threshold: 0, rangeDistribution: 'equal' })._getRanges(), []);
  assert.deepEqual(loaded({ steps: 3, threshold: 255, blackOnWhite: false, rangeDistribution: 'equal' })._getRanges(), []);
  assert.throws(() => loaded({ threshold: 0, rangeDistribution: 'equal' })._getRanges(), { message: 'Invalid range "1...0"' });
  assert.throws(() => loaded({ threshold: 255, blackOnWhite: false, rangeDistribution: 'equal' }).getSVG(), { message: 'Invalid range "255...254"' });
});

test('the default document: opacities follow the printed, rounded values', () => {
  const svg = loaded().getSVG();
  assert.deepEqual([...svg.matchAll(/fill-opacity="([^"]+)"/g)].map((m) => m[1]), ['0.216', '0.440', '0.678']);
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="12" height="4" viewBox="0 0 12 4" version="1.1">\n\t<path fill-opacity="0.216" d="M 1 2 '));
});

test('getSymbol has no separators and empty fills', () => {
  const sym = loaded({ steps: 2, threshold: 220, rangeDistribution: 'equal' }).getSymbol('s');
  assert.match(sym, /^<symbol viewBox="0 0 12 4" id="s"><path fill-opacity="0.529" d="M 1 2 /);
  assert.match(sym, /fill="" fill-rule="evenodd"\/><path fill-opacity="0.667" /);
});

test('width and height are ignored; background adds the rect', () => {
  const svg = loaded({ width: 99, height: 10, background: '#ffffff' }).getSVG();
  assert.match(svg, /width="12" height="4"/);
  assert.match(svg, /\n\t<rect x="0" y="0" width="100%" height="100%" fill="#ffffff" \/>\n/);
});

test('an empty result prints no path at all', () => {
  const p = new Posterizer();
  p.loadImage(new Jimp(3, 3, 0xffffffff), () => {});
  assert.equal(p.getSVG(), '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="3" viewBox="0 0 3 3" version="1.1">\n</svg>');
});

test('stops that round together raise Invalid range', () => {
  assert.throws(() => loaded({ steps: [100, 100.4] }).getSVG(), { message: 'Invalid range "101...100"' });
});

test('five automatic steps print the warning', () => {
  const original = console.log;
  const lines = [];
  console.log = (line) => lines.push(line);
  try { loaded({ steps: 5 }).getSVG(); } finally { console.log = original; }
  assert.deepEqual(lines, ['[Warning]: Threshold computation for more than 5 levels may take a long time']);
});

test('posterize() hands back the document and the instance', () => {
  let result;
  posterize(pzex(), (err, svg, instance) => { result = [err, svg, instance]; });
  assert.equal(result[0], null);
  assert.ok(result[2] instanceof Posterizer);
  assert.equal(result[1], result[2].getSVG());
});
