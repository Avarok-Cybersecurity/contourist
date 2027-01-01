// A Markdown table of this tree's speed against the last release and potrace, from the JSON
// lines bench/run.mjs wrote. Usage: node scripts/bench/compare.mjs <results.jsonl>
import { fmtMs, fmtRatio, loadRecords, msPerImage, reps, versionOf } from './data.mjs';

const [file] = process.argv.slice(2);
if (!file) throw new Error('usage: compare.mjs <results.jsonl>');
const { records, machine } = loadRecords([file]);
const others = ['contourist-released', 'potrace'];
const cells = [...new Map(records.map((r) => [`${r.workload} ${r.threads}`, r])).values()];
console.log(`Machine: ${machine}. Median of ${reps(records)} processes. A ratio above 1× means this tree is faster.\n`);
console.log(`| workload | threads | this tree, per image | ${others.map((id) => `${id} ${versionOf(records, id)} | ÷ this tree`).join(' | ')} |`);
console.log(`|---|---:|---:|${others.map(() => '---:|---:').join('|')}|`);
for (const { workload, threads } of cells) {
  const ours = msPerImage(records, 'contourist', workload, threads);
  const rest = others.map((id) => {
    const theirs = msPerImage(records, id, workload, threads);
    return `${fmtMs(theirs)} | ${fmtRatio(theirs, ours)}`;
  });
  console.log(`| ${workload} | ${threads} | ${fmtMs(ours)} | ${rest.join(' | ')} |`);
}
