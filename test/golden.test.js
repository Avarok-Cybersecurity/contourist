'use strict';
// Every case of the golden corpus through the package, byte for byte. Cases listed in
// golden-known.json are reported as todo with the recorded reason; one that starts matching
// fails, so the list cannot go stale.
const test = require('node:test');
const assert = require('node:assert/strict');
const { readCases, replay } = require('./golden-cases');
const known = require('./golden-known.json');

const cases = readCases();
const knownSet = new Set(known.cases);

test('the corpus holds 1258 cases', () => {
  assert.equal(cases.length, 1258);
});

for (const [i, c] of cases.entries()) {
  const name = `#${i} ${c.image} ${c.api} ${JSON.stringify(c.options)}${c.args ? ' ' + JSON.stringify(c.args) : ''}`;
  const want = c.error || c.out;
  if (knownSet.has(i)) {
    test(name, async (t) => {
      const got = await replay(c);
      assert.notEqual(got.error || got.out, want, 'now matches: remove it from golden-known.json');
      t.todo(known.reason);
    });
    continue;
  }
  test(name, async () => {
    const got = await replay(c);
    if (c.error) assert.equal(got.error, c.error);
    else assert.equal(got.out, c.out);
  });
}
