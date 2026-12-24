// The differential test: --count random cases (default 5000) from --seed, split over
// --workers worker threads (default 4), each compared byte for byte with potrace 2.1.8.
// Fails on any mismatch that is not in curve optimisation, or when those exceed --max-opticurve
// (a fraction, default 0.002). Prints one JSON summary line.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';

const require = createRequire(import.meta.url);

if (!isMainThread) {
  const { makeCase } = require('./cases');
  const { compare } = require('./compare');
  for (const seed of workerData.seeds) parentPort.postMessage(await compare(makeCase(seed)));
} else {
  const { values } = parseArgs({ options: {
    count: { type: 'string' }, seed: { type: 'string' }, workers: { type: 'string' }, 'max-opticurve': { type: 'string' },
  } });
  const required = (name, fallbackRationale) => {
    if (values[name] === undefined) return fallbackRationale;
    const n = Number(values[name]);
    if (!Number.isFinite(n)) throw new Error(`--${name} must be a number`);
    return n;
  };
  const count = required('count', 5000);
  const first = required('seed', 1);
  const workers = Math.min(required('workers', 4), 4);
  const maxOpticurve = required('max-opticurve', 0.002);
  const results = [];
  await Promise.all(Array.from({ length: workers }, (_, k) => new Promise((resolve, reject) => {
    const seeds = [];
    for (let s = first + k; s < first + count; s += workers) seeds.push(s);
    const worker = new Worker(new URL(import.meta.url), { workerData: { seeds } });
    worker.on('message', (r) => results.push(r));
    worker.on('error', reject);
    worker.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`worker exited with ${code}`))));
  })));
  const bad = results.filter((r) => !r.same);
  const other = bad.filter((r) => r.kind === 'other').map((r) => r.seed).sort((a, b) => a - b);
  const opticurve = bad.filter((r) => r.kind === 'opticurve').map((r) => r.seed).sort((a, b) => a - b);
  console.log(JSON.stringify({ cases: results.length, same: results.length - bad.length, opticurve: opticurve.length, other: other.length,
    otherSeeds: other.slice(0, 50), opticurveSeeds: opticurve.slice(0, 50) }));
  if (results.length !== count || other.length > 0 || opticurve.length > maxOpticurve * count) process.exitCode = 1;
}
