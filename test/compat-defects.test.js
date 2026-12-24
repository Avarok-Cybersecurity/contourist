'use strict';
// Defects of potrace 2.1.8: five the spec records and one the upstream suite relies on. Four
// are kept for compatibility; two are fixed. Each has
// a row in docs/COMPAT.md under the same name.
const test = require('node:test');
const assert = require('node:assert/strict');
const { Potrace, Posterizer, trace, posterize } = require('..');
const { image } = require('./helpers');

test('kept: the image-edge wrap joins a right-edge pixel to the next row', () => {
  const p = new Potrace({ turdSize: 0 });
  p.loadImage(image(['...#', '#...', '....']), () => {});
  assert.equal(p.getPathTag('x').match(/d="([^"]*)"/)[1],
    'M 3.333 0.667 C 3.700 1.033, 4.300 1.033, 4.667 0.667 C 5.033 0.300, 4.733 -0, 4 -0 C 3.267 -0, 2.967 0.300, 3.333 0.667');
});

test("kept: fillStrategy 'spread' throws from every render", () => {
  const p = new Posterizer({ fillStrategy: 'spread', steps: 3 });
  p.loadImage(image(['.#', '#.']), () => {});
  for (const render of [() => p.getSVG(), () => p.getSymbol('s')]) {
    assert.throws(render, { name: 'TypeError', message: "Cannot read properties of null (reading 'getStats')" });
  }
});

test('kept: the Posterizer ignores width and height', () => {
  const p = new Posterizer({ width: 99, height: 10 });
  p.loadImage(image(['....', '.##.', '.##.', '....']), () => {});
  assert.match(p.getSVG(), /width="4" height="4" viewBox="0 0 4 4"/);
});

test('kept: a second image keeps the first image\'s paths until a tracing parameter changes', () => {
  const p = new Potrace();
  p.loadImage(image(['....', '.##.', '.##.', '....']), () => {});
  const first = p.getPathTag();
  p.loadImage(image(['...', '...', '...', '...', '...']), () => {});
  assert.equal(p.getPathTag(), first);
  assert.match(p.getSVG(), /width="3" height="5"/);
  p.setParameters({ color: 'red' });
  assert.match(p.getPathTag(), /d="M 1 2 /);
  p.setParameters({ turdSize: 3 });
  assert.match(p.getPathTag(), /d=""/);
});

test('fixed: a width-1 image with foreground below the first row finishes', () => {
  for (const rows of [['.', '#'], ['#', '#'], ['.', '#', '.'], ['#', '#', '#']]) {
    let svg;
    trace(image(rows), { turdSize: 0 }, (err, out) => { assert.equal(err, null); svg = out; });
    assert.match(svg, /<path d="M [^"]+" stroke="none"/, JSON.stringify(rows));
  }
});

test('fixed: a decode failure reaches the callback as err', async () => {
  for (const input of [Buffer.from('not an image'), Buffer.alloc(0), '/nonexistent/contourist.png']) {
    for (const run of [trace, posterize]) {
      const err = await new Promise((resolve) => run(input, (e, svg) => { assert.equal(svg, undefined); resolve(e); }));
      assert.ok(err instanceof Error, String(input));
    }
  }
});
