'use strict';
// Every case of the golden corpus through the package, byte for byte.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readCases, replay } = require('./golden-cases');

const cases = readCases();

test('the corpus holds 1258 cases', () => {
  assert.equal(cases.length, 1258);
});

for (const [i, c] of cases.entries()) {
  const name = `#${i} ${c.image} ${c.api} ${JSON.stringify(c.options)}${c.args ? ' ' + JSON.stringify(c.args) : ''}`;
  test(name, async () => {
    const got = await replay(c);
    if (c.error) assert.equal(got.error, c.error);
    else assert.equal(got.out, c.out);
  });
}
