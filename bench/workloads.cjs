'use strict';
// One pass of a workload over a set of images, for one contender. Every function resolves with
// the SVG text of each image, so outputs can be compared before anything is timed.

const call = (fn, input, options) => new Promise((resolve, reject) => {
  fn(input, options, (err, svg) => (err ? reject(err) : resolve(svg)));
});

const WORKLOADS = {
  // Buffer in, SVG out: decoding is part of the work.
  e2e: async ({ lib }, images) => {
    const out = [];
    for (const img of images) out.push(await call(lib.trace, img.bytes, {}));
    return out;
  },
  // Already-decoded input: a Jimp image of the contender's own Jimp, traced synchronously.
  decoded: async ({ lib }, images) => images.map((img) => {
    const p = new lib.Potrace();
    p.loadImage(img.decoded, () => {});
    return p.getSVG();
  }),
  // Buffer in, four-step posterized SVG out.
  posterize4: async ({ lib }, images) => {
    const out = [];
    for (const img of images) out.push(await call(lib.posterize, img.bytes, { steps: 4 }));
    return out;
  },
};

/** Reads each input file and decodes it once with the contender's Jimp. */
async function prepare({ Jimp }, files, read) {
  return Promise.all(files.map(async (file) => {
    const bytes = read(file);
    return { file, bytes, decoded: await Jimp.read(bytes) };
  }));
}

module.exports = { WORKLOADS, prepare };
