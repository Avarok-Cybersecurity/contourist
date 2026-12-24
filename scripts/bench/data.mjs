// Loads benchmark JSON lines (bench/run.mjs) and reduces them to medians per cell. The single
// source for the generated table, the charts and every number quoted elsewhere.
import { readFileSync } from 'node:fs';

export function loadRecords(files) {
  const records = files.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line.trim() !== '')
      .map((line) => JSON.parse(line)),
  );
  if (records.length === 0) throw new Error('no benchmark records');
  const machines = new Set(records.map((r) => `${r.machine}, ${r.cores} cores, ${r.ramGB} GB, ${r.os}, Node ${r.node}`));
  if (machines.size !== 1) throw new Error(`results mix machines: ${[...machines].join(' | ')}`);
  if (records.some((r) => r.identical !== true)) throw new Error('a record was measured without identical output');
  return { records, machine: [...machines][0] };
}

export function median(values) {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const select = (records, contender, workload, threads) =>
  records.filter((r) => r.contender === contender && r.workload === workload && r.threads === threads);

/** Median images per second (all threads together) of one cell, or null when not measured. */
export const ips = (records, contender, workload, threads) =>
  median(select(records, contender, workload, threads).map((r) => r.imagesPerSecond));

/** Median wall milliseconds per image in one thread of one cell. */
export const msPerImage = (records, contender, workload, threads) =>
  median(select(records, contender, workload, threads).map((r) => r.msPerImage));

/** The version each contender reported; fails if a contender's records disagree. */
export function versionOf(records, contender) {
  const seen = new Set(records.filter((r) => r.contender === contender).map((r) => r.version));
  if (seen.size !== 1) throw new Error(`${contender}: versions ${[...seen].join(', ') || 'none'}`);
  return [...seen][0];
}

/** The highest 1-minute load recorded while any cell ran. */
export const maxLoad = (records) => Math.max(...records.map((r) => r.load1));

export function reps(records) {
  const counts = new Map();
  for (const r of records) {
    const key = `${r.contender}/${r.workload}/${r.threads}`;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Math.min(...counts.values());
}

const digits = (v) => (v >= 100 ? 0 : v >= 10 ? 1 : 2);
export const fmtIps = (v) => (v === null ? '–' : `${v.toFixed(digits(v))}/s`);
export const fmtMs = (v) => (v === null ? '–' : `${v.toFixed(digits(v))} ms`);
/** How many times faster `ours` is than `theirs`, from throughputs. */
export const fmtRatio = (ours, theirs) => (ours === null || theirs === null ? '–' : `${(ours / theirs).toFixed(2)}×`);
