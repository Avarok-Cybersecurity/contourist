# 03 — Speed thesis

Where potrace 2.1.8 spends its time, what contourist does instead, and the predicted result.

## Where the reference spends its time

Black-box (Apple M3 Max, Node 22): a 1200×630 PNG takes 12.8 ms to decode with Jimp and 27.9 ms to
trace; 1600×900 takes 22.3 ms and 43.1 ms. Tracing — per-pixel luminance, path walking, curve
optimisation and string building in JavaScript objects — is two thirds of the time.

## Mechanism

1. One copy of the RGBA buffer into WebAssembly memory; a packed bit-per-pixel bitmap.
2. Path decomposition over machine words; polygon and curve optimisation over flat arrays.
3. SVG written into one byte buffer with a `toFixed(3)`-exact number formatter.
4. Posterize computes all layers in one pass over one histogram.

## Prediction

Trace step ≥ 4× faster; end to end (decode included) ≥ 2× on single images and on N worker
threads, since each worker gains the same per-image speed-up.

## Result

Measured on the same machine (the [benchmark](05-bench.md)): end to end 2.2× on one thread and
3.1× at 16 workers, which meets the end-to-end prediction; posterize 8.3×. The trace step alone
(already-decoded input) is 2.5×, short of the predicted 4×; where the remaining time goes
has not been profiled yet. These figures are for 0.1.0, which read JPEG files with Jimp's decoder.
