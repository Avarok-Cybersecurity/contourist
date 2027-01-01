'use strict';
// The WebAssembly module, instantiated synchronously once per process or worker, and the calls
// into it: copy the input in, call, copy the output out, give the memory back. crates/contourist-wasm
// says what each entry point does.
const fs = require('node:fs');
const path = require('node:path');

const file = path.join(__dirname, 'wasm', 'contourist_wasm_bg.wasm');
const { exports: raw } = new WebAssembly.Instance(new WebAssembly.Module(fs.readFileSync(file)), {});

// Rust's name for a function ends with its length and the name written in the source.
const SYMBOL = /^_R\w*?_15contourist_wasm\d+([a-z]\w*)$/;
const core = {};
for (const [symbol, fn] of Object.entries(raw)) {
  const match = SYMBOL.exec(symbol);
  if (match) core[match[1]] = fn;
}

const put = (View, address, values) => new View(raw.memory.buffer, address, values.length).set(values);
const putBytes = (bytes) => put(Uint8Array, core.reserve_bytes(bytes.length), bytes);
const putCounts = (counts) => put(Float64Array, core.reserve_counts(counts.length), counts);

const outView = () => Buffer.from(raw.memory.buffer, core.out_address() >>> 0, core.out_length());
const outBytes = () => new Uint8Array(raw.memory.buffer, core.out_address() >>> 0, core.out_length()).slice();
const outNumbers = () => new Float64Array(raw.memory.buffer, core.numbers_address() >>> 0, core.numbers_length()).slice();

/** Runs `call` and gives the module's buffers back, whatever it returns or throws. */
function scoped(call) {
  try {
    return call();
  } finally {
    core.release();
  }
}

function image() {
  const data = Buffer.from(outBytes().buffer);
  return { width: core.image_width(), height: core.image_height(), data };
}

module.exports = {
  luminanceOfRgba: (rgba) => scoped(() => {
    putBytes(rgba);
    core.luminance_of_rgba();
    return outBytes();
  }),
  histogramOf: (levels) => scoped(() => {
    putBytes(levels);
    core.histogram_of();
    return outNumbers();
  }),
  autoThreshold: (counts, total) => scoped(() => {
    putCounts(counts);
    return core.auto_threshold(total);
  }),
  multilevel: (counts, total, k, lo, hi) => scoped(() => {
    putCounts(counts);
    core.multilevel_thresholds(total, k, lo, hi);
    return Array.from(outBytes());
  }),
  scoreTable: (counts, total) => scoped(() => {
    putCounts(counts);
    core.score_table(total);
    return outNumbers();
  }),
  pathData: (levels, ...options) => scoped(() => {
    putBytes(levels);
    if (!core.path_data(...options)) throw new Error('contourist: a traced path did not close');
    return outView().latin1Slice();
  }),
  /** The pixels of a JPEG file, or undefined when it is not one read here. */
  decodeJpeg: (bytes) => scoped(() => {
    putBytes(bytes);
    return core.decode_jpeg() ? image() : undefined;
  }),
  /** The same for a PNG file; `inflate(stream, length)` gives its data, or undefined. */
  decodePng: (bytes, inflate) => scoped(() => {
    putBytes(bytes);
    const length = core.png_compressed() >>> 0;
    const data = length === 0 ? undefined : inflate(outView(), length);
    if (data === undefined) return undefined;
    put(Uint8Array, core.reserve_more(data.length), data);
    return core.png_pixels() ? image() : undefined;
  }),
};
