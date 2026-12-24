// One benchmark cell in a fresh process: a contender, a workload and a thread count. Warms up
// with one pass on every thread, then times one more pass on all threads at once, and prints
// one JSON object. With threads > 1 each worker thread runs the whole image set.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { load } = require('./contenders.cjs');
const { WORKLOADS, prepare } = require('./workloads.cjs');
const read = (file) => readFileSync(new URL(`./inputs/${file}`, import.meta.url));

async function pass(contender, workload, images) {
  const start = process.hrtime.bigint();
  await WORKLOADS[workload](contender, images);
  return Number(process.hrtime.bigint() - start) / 1e6;
}

if (!isMainThread) {
  const { name, workload, files } = workerData;
  const contender = load(name);
  const images = await prepare(contender, files, read);
  await pass(contender, workload, images);
  parentPort.postMessage('warm');
  parentPort.once('message', async () => parentPort.postMessage(await pass(contender, workload, images)));
} else {
  const [name, workload, threadsArg, ...files] = process.argv.slice(2);
  const threads = Number(threadsArg);
  if (!WORKLOADS[workload] || !(threads >= 1) || files.length === 0) {
    throw new Error('usage: cell.mjs <contender> <workload> <threads> <file>...');
  }
  const contender = load(name);
  let wallMs;
  if (threads === 1) {
    const images = await prepare(contender, files, read);
    await pass(contender, workload, images);
    wallMs = await pass(contender, workload, images);
  } else {
    const workers = Array.from({ length: threads }, () => new Worker(new URL(import.meta.url), { workerData: { name, workload, files } }));
    await Promise.all(workers.map((w) => new Promise((resolve) => w.once('message', resolve))));
    const start = process.hrtime.bigint();
    await Promise.all(workers.map((w) => new Promise((resolve) => { w.once('message', resolve); w.postMessage('go'); })));
    wallMs = Number(process.hrtime.bigint() - start) / 1e6;
    await Promise.all(workers.map((w) => w.terminate()));
  }
  const images = files.length * threads;
  console.log(JSON.stringify({ contender: name, version: contender.version, workload, threads, images, wallMs,
    msPerImage: wallMs / files.length, imagesPerSecond: (images * 1000) / wallMs }));
}
