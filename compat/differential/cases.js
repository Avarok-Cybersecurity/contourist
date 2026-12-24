'use strict';
// Seeded random cases for the differential test: an image description and an option set.
// Pure: the same seed always gives the same case.

function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));
  const pick = (list) => list[int(0, list.length - 1)];
  const chance = (p) => next() < p;
  return { next, int, pick, chance };
}

const KINDS = ['noise', 'blobs', 'gradient', 'bands', 'sparse'];

function imageSpec(r) {
  // Width 1 is excluded: potrace never returns for most width-1 images (docs/COMPAT.md).
  const w = r.chance(0.15) ? r.int(2, 6) : r.int(2, 72);
  const h = r.chance(0.15) ? r.int(1, 6) : r.int(1, 72);
  return {
    w, h, kind: r.pick(KINDS), seed: r.int(0, 2 ** 31 - 1),
    alpha: r.chance(0.2), colour: r.chance(0.5),
    format: r.chance(0.3) ? 'jpeg' : 'png', quality: r.int(30, 95),
  };
}

function potraceOptions(r) {
  const o = {};
  if (r.chance(0.5)) o.turnPolicy = r.pick(['black', 'white', 'left', 'right', 'minority', 'majority']);
  if (r.chance(0.5)) o.turdSize = r.pick([0, 1, 2, 3, 5, r.next() * 8]);
  if (r.chance(0.5)) o.alphaMax = r.pick([0, 0.5, 1, 1.3334, r.next() * 1.5]);
  if (r.chance(0.3)) o.optCurve = r.chance(0.5);
  if (r.chance(0.4)) o.optTolerance = r.pick([0, 0.2, 0.5, 1, r.next()]);
  if (r.chance(0.5)) o.threshold = r.pick([-1, 0, 255, r.int(1, 254), r.int(0, 254) + 0.5]);
  if (r.chance(0.4)) o.blackOnWhite = r.chance(0.5);
  if (r.chance(0.3)) o.color = r.pick(['auto', '#ff0000', 'red', 'rgba(0,0,0,0.5)']);
  if (r.chance(0.3)) o.background = r.pick(['transparent', '#fff', 'blue']);
  return o;
}

function posterizerOptions(r) {
  const o = potraceOptions(r);
  delete o.color;
  if (r.chance(0.6)) {
    o.steps = r.chance(0.3)
      ? Array.from({ length: r.int(0, 5) }, () => r.int(0, 255))
      : r.pick([-1, 2, 3, 4, 5, r.int(2, 12)]);
  }
  if (r.chance(0.5)) o.fillStrategy = r.pick(['dominant', 'mean', 'median', 'spread']);
  if (r.chance(0.5)) o.rangeDistribution = r.pick(['auto', 'equal']);
  // Automatic ranges search every tuple of levels: at 5 steps potrace takes over 30 s an image.
  if (o.rangeDistribution !== 'equal' && typeof o.steps === 'number' && o.steps > 4) o.steps = 4;
  return o;
}

function makeCase(seed) {
  const r = rng(seed);
  const api = r.chance(0.6) ? 'trace' : 'posterize';
  const image = imageSpec(r);
  const options = api === 'trace' ? potraceOptions(r) : posterizerOptions(r);
  if (r.chance(0.15)) {
    options.width = r.int(1, 200);
    if (r.chance(0.5)) options.height = r.int(1, 200);
  }
  return { seed, api, image, options };
}

module.exports = { rng, makeCase };
