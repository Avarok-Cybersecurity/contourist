'use strict';
// Pure rules of the Posterizer: colour stops, each layer's colour range, colour and intensity.

function ordered(values, blackOnWhite) {
  return values.slice().sort((a, b) => (blackOnWhite ? b - a : a - b));
}

function equal(threshold, steps, blackOnWhite) {
  const step = (blackOnWhite ? threshold : 255 - threshold) / steps;
  const out = [threshold];
  for (let k = steps - 1; k >= 1; k--) out.push(blackOnWhite ? step * k : threshold + step * k);
  return ordered(out.filter((v) => (blackOnWhite ? v > 0 : v < 255)), blackOnWhite);
}

function fromArray(steps, threshold, blackOnWhite) {
  const kept = [];
  for (const v of steps) {
    if (v >= 0 && v <= 255 && kept.indexOf(v) === -1) kept.push(v);
  }
  if (kept.every((v) => v < threshold)) kept.push(threshold);
  return ordered(kept, blackOnWhite);
}

/** The luminance levels a layer takes its colour from. */
function colorRange(colorStops, i, blackOnWhite) {
  const R = Math.round;
  const last = i === colorStops.length - 1;
  if (blackOnWhite) return [last ? 0 : R(colorStops[i + 1]) + 1, R(colorStops[i])];
  return [R(colorStops[i]), last ? 255 : R(colorStops[i + 1]) - 1];
}

/** The layer colour before the clamp; -1 means no colour. */
function rawColour(histogram, stats, strategy, i, lo, hi) {
  switch (strategy) {
    case 'mean': return stats.levels.mean;
    case 'median': return stats.levels.median;
    case 'dominant': return histogram.getDominantColor(lo, hi, Math.min(5, hi - lo));
    default: return i === 0 ? -1 : lo;
  }
}

/** A layer's intensity: 0 for no colour, otherwise its darkness (or lightness) in 0..1. */
function intensity(colour, i, lo, hi, blackOnWhite) {
  if (colour === -1 || Number.isNaN(colour)) return 0;
  let c = colour;
  if (i >= 1) {
    const mirror = (x) => (blackOnWhite ? 255 - x : x);
    const ma = blackOnWhite ? 255 - hi : lo;
    const mb = blackOnWhite ? 255 - lo : hi;
    const lim = ma + (mb - ma) * 0.1;
    if (mirror(c) < lim) c = mirror(Math.round(lim));
  }
  return blackOnWhite ? (255 - c) / 255 : c / 255;
}

module.exports = { ordered, equal, fromArray, colorRange, rawColour, intensity };
