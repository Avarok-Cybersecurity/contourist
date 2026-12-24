'use strict';
// Two outlines whose curve optimisation turns on the last bits of an intermediate value, with
// potrace 2.1.8's output recorded from the oracle. Seed 579 needs the area of a run that wraps
// past the first segment summed in potrace's order; seed 1781 needs its order for the
// distance to a corner's control point, where two candidate joins differ only in rounding.
const test = require('node:test');
const assert = require('node:assert/strict');
const contourist = require('..');
const { makeCase } = require('../compat/differential/cases');
const { render } = require('../compat/differential/images');
const { cases } = require('./fixtures/opticurve-rounding.json');

for (const [seed, want] of Object.entries(cases)) {
  test(`differential seed ${seed} prints potrace's curves`, async () => {
    const c = makeCase(Number(seed));
    const Class = c.api === 'trace' ? contourist.Potrace : contourist.Posterizer;
    const instance = new Class(c.options);
    const input = await render(c.image);
    await new Promise((resolve, reject) => instance.loadImage(input, (err) => (err ? reject(err) : resolve())));
    assert.equal(instance.getSVG(), want);
  });
}
