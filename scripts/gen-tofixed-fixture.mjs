// Writes crates/contourist-core/tests/fixtures/tofixed.txt: one line per double, its bit pattern
// in hex then the text V8's Number.prototype.toFixed(3) gives for it. The values cover exact
// ties, values a hair either side of ties, signed zero, huge and non-finite numbers, and a
// deterministic pseudo-random spread of magnitudes. Run with --check to verify the file.
import { readFileSync, writeFileSync } from 'node:fs';

const out = new URL('../crates/contourist-core/tests/fixtures/tofixed.txt', import.meta.url);
const view = new DataView(new ArrayBuffer(8));
const hex = (x) => { view.setFloat64(0, x); return view.getBigUint64(0).toString(16).padStart(16, '0'); };
const fromBits = (b) => { view.setBigUint64(0, b); return view.getFloat64(0); };

const values = [0, -0, 0.5, -0.5, 0.0625, -0.0625, 0.3125, 28.6875, 16.3125, -0.0001, 0.0005, 0.0015,
  1.0005, 2.5, 1e20, 1e21 - 65536, 1e21, -1e21, 3e21, 1.7976931348623157e308, 5e-324, NaN, Infinity,
  -Infinity, 123456789.0125, 0.1, 0.2, 0.3, 1 / 3, -2 / 3, 999.9995, 999.99949999, 4503599627370495.5];
for (let k = 0; k < 4000; k++) values.push(k / 16, -k / 16 - 0.0005, k * 0.001 + 0.0005);
let s = 0x9e3779b97f4a7c15n;
for (let k = 0; k < 3000; k++) {
  s = (s * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
  const exp = BigInt(1023 - 30 + Number(s >> 58n) * 2) << 52n;
  const x = fromBits(exp | (s & ((1n << 52n) - 1n)));
  values.push(k % 2 ? -x : x);
  values.push(Math.round(x * 1000) / 1000 + 0.0005);
}
const text = values.map((x) => `${hex(x)} ${x.toFixed(3)}`).join('\n') + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== text) { console.error('tofixed.txt is stale'); process.exit(1); }
} else {
  writeFileSync(out, text);
}
