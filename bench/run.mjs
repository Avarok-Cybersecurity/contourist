// Runs the benchmark: checks that the contenders (--contender, default contourist,potrace) print identical SVG for every input and
// workload, then measures each cell as the median of --reps fresh processes (default 5), and
// appends one JSON line per process to bench/results/<date>-<machine>.jsonl. Waits while the
// 1-minute load average is above 8, and records it.
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import { parseArgs } from 'node:util';

const require = createRequire(import.meta.url);
const { load } = require('./contenders.cjs');
const { WORKLOADS, prepare } = require('./workloads.cjs');

const { values } = parseArgs({ options: { reps: { type: 'string' }, only: { type: 'string' }, contender: { type: 'string' } } });
// The two the published table compares.
const contenders = values.contender === undefined ? ['contourist', 'potrace'] : values.contender.split(',');
// Five processes per cell is the method docs/design/05-bench.md describes.
const reps = values.reps === undefined ? 5 : Number(values.reps);
const MAX_LOAD = 8;
const CELLS = [['e2e', 1], ['decoded', 1], ['posterize4', 1], ['e2e', 4], ['e2e', 16]]
  .filter(([w]) => values.only === undefined || values.only.split(',').includes(w));

const inputs = JSON.parse(readFileSync(new URL('./inputs.json', import.meta.url), 'utf8'));
const files = [...inputs.fetched, ...inputs.generated].map((i) => i.file);
const read = (file) => readFileSync(new URL(`./inputs/${file}`, import.meta.url));

const machine = {
  machine: os.cpus()[0].model.trim(),
  cores: os.cpus().length,
  ramGB: Math.round(os.totalmem() / 2 ** 30),
  os: `${os.type()} ${os.release()} ${os.arch()}`,
  node: process.versions.node,
};
const slug = machine.machine.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const out = new URL(`./results/${new Date().toISOString().slice(0, 10)}-${slug}.jsonl`, import.meta.url);
mkdirSync(new URL('./results/', import.meta.url), { recursive: true });

async function waitForQuiet() {
  for (;;) {
    const load1 = os.loadavg()[0];
    if (load1 <= MAX_LOAD) return load1;
    console.error(`load ${load1.toFixed(2)} > ${MAX_LOAD}; waiting`);
    await new Promise((resolve) => setTimeout(resolve, 15000));
  }
}

for (const workload of new Set(CELLS.map(([w]) => w))) {
  const outputs = {};
  for (const name of contenders) {
    const contender = load(name);
    outputs[name] = await WORKLOADS[workload](contender, await prepare(contender, files, read));
  }
  files.forEach((file, i) => {
    if (new Set(contenders.map((name) => outputs[name][i])).size > 1) throw new Error(`${workload} ${file}: outputs differ`);
  });
  console.error(`${workload}: identical output for ${files.length} inputs`);
}

const cellScript = new URL('./cell.mjs', import.meta.url).pathname;
for (let rep = 1; rep <= reps; rep++) {
  for (const [workload, threads] of CELLS) {
    for (const name of contenders) {
      const load1 = await waitForQuiet();
      const line = execFileSync(process.execPath, [cellScript, name, workload, String(threads), ...files], { encoding: 'utf8' });
      const record = { ...JSON.parse(line), rep, load1: Number(load1.toFixed(2)), identical: true, ...machine };
      appendFileSync(out, `${JSON.stringify(record)}\n`);
      console.error(`${rep}/${reps} ${name} ${workload} x${threads}: ${record.msPerImage.toFixed(1)} ms/image`);
    }
  }
}
