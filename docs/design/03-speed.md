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

On GitHub's Linux x86-64 runner (the [benchmark](05-bench.md)), 0.2.0 is 2.4× faster end to end on one
thread and 3.4× with 4 workers, which meets the end-to-end prediction; posterize 6.7×. The trace step
alone (already-decoded input) is 2.2×, short of the predicted 4×; where the remaining time goes has not
been profiled yet. Reading PNG and JPEG files in WebAssembly, new in 0.2.0, made end to end 1.23× to 1.41×
faster than 0.1.1 there and on two other runners; the trace step did not change (0.99× to 1.06×).
