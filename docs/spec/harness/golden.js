// Golden corpus harness: runs potrace 2.1.8 (black box) on the spec author's images.
const potrace = require('potrace');
const fs = require('fs');
const path = require('path');
const G = process.argv[2];
const OUT = path.join(G, 'golden.jsonl');
let uncaught = null;
process.on('uncaughtException', (e) => { uncaught = e; });

const img = (n) => `golden/${n}`;
const abs = (rel) => path.join(G, '..', rel);
const cases = [];
const add = (image, api, options, args) => cases.push({image: img(image), api, options, ...(args ? {args} : {})});

const SHAPES = ['dot1', 'dot_in3', 'pair_h', 'sq2_in4', 'sq3_in5', 'sq4_in6', 'rect_3x6', 'L_shape', 'L_thick', 'T_shape', 'plus', 'ring5', 'ring_hole1', 'ring_thick', 'nested', 'checker2', 'checker_blocks', 'diag_blocks', 'anti_blocks', 'diag_pixels', 'stairs', 'stairs_thin', 'stairs_2', 'triangle', 'disc_r2', 'disc_r3', 'disc_r5', 'disc_r8', 'disc_r12', 'annulus', 'speckles', 'blob_sizes'];
const EDGES = ['black_2x2', 'black_3x2', 'black_5x5', 'black_16', 'white_8', 'white1', 'edge_row', 'edge_col', 'edge_wrap_pair', 'edge_right_block', 'edge_left_block', 'edge_corners', 'edge_frame', 'line_1x9'];
const GLYPHS = ['glyph_A', 'glyph_B', 'glyph_G', 'glyph_R', 'glyph_8', 'glyph_pct', 'glyph_q', 'word_contour', 'word_text', 'word_knox_inv'];
const GRAY = ['ramp_256x4', 'grad_h', 'grad_v', 'grad_radial', 'grad_diag', 'bands4', 'squares_levels', 'three_discs', 'noise16', 'noise32', 'blocks64', 'smooth96', 'rgb_primaries', 'hue_wheel', 'color_blocks48'];
const ALPHA = ['alpha_disc', 'alpha_grad', 'alpha_red_grad', 'alpha_semi_shapes', 'alpha_white_on_clear'];
const BIG = ['noise64', 'binary_noise32', 'smooth200x150', 'composite256'];
const JPEGS = ['glyph_A_q90', 'word_contour_q85', 'grad_h_q90', 'three_discs_q75', 'smooth96_q80', 'color_blocks48_q70', 'squares_levels_q95', 'disc_r12_q60', 'blocks64_q90', 'hue_wheel_q85'];
const png = (n) => n + '.png';

// ---- trace: defaults on everything
for (const n of [...SHAPES, ...EDGES, ...GLYPHS, ...GRAY, ...ALPHA, ...BIG]) add(png(n), 'trace', {});
for (const n of JPEGS) { add(n + '.jpg', 'trace', {}); add(n + '.jpg', 'trace', {threshold: 128}); add(n + '.jpg', 'posterize', {steps: 3}); }
// turdSize 0 on shapes and edges (keeps 1-2 pixel paths)
for (const n of [...SHAPES, ...EDGES]) add(png(n), 'trace', {turdSize: 0});
// turnPolicy, every value
const TP = ['black', 'white', 'left', 'right', 'minority', 'majority'];
for (const n of ['checker2', 'checker_blocks', 'diag_blocks', 'anti_blocks', 'diag_pixels', 'stairs_thin', 'speckles', 'binary_noise32', 'glyph_pct', 'word_knox_inv', 'edge_corners']) for (const tp of TP) add(png(n), 'trace', {turnPolicy: tp, turdSize: 0});
// turdSize values
for (const n of ['blob_sizes', 'speckles', 'binary_noise32', 'nested']) for (const ts of [0, 1, 1.5, 3, 4, 9, 10, 16, 25, 100, -1]) add(png(n), 'trace', {turdSize: ts});
// alphaMax
for (const n of ['L_shape', 'L_thick', 'sq4_in6', 'triangle', 'disc_r8', 'glyph_A', 'glyph_8', 'stairs', 'word_contour']) for (const am of [0, 0.25, 0.5, 0.75, 1.0, 1.2, 1.3334, 2]) add(png(n), 'trace', {alphaMax: am});
// optCurve / optTolerance
for (const n of ['sq4_in6', 'L_shape', 'disc_r12', 'annulus', 'glyph_G', 'glyph_8', 'word_contour', 'smooth96', 'triangle']) {
  add(png(n), 'trace', {optCurve: false});
  add(png(n), 'trace', {optCurve: false, alphaMax: 0});
  for (const ot of [0, 0.05, 0.5, 1, 3]) add(png(n), 'trace', {optTolerance: ot});
}
// threshold and blackOnWhite
for (const n of ['ramp_256x4', 'grad_h', 'grad_radial', 'bands4', 'squares_levels', 'three_discs', 'noise16', 'smooth96', 'hue_wheel', 'alpha_grad', 'alpha_semi_shapes', 'rgb_primaries', 'color_blocks48']) {
  for (const th of [0, 1, 64, 127, 128, 200, 254, 255]) add(png(n), 'trace', {threshold: th});
  for (const th of [-1, 0, 100, 200, 255]) add(png(n), 'trace', {threshold: th, blackOnWhite: false});
  add(png(n), 'trace', {threshold: 127.5});
}
for (const n of ['glyph_A', 'word_knox_inv', 'ring_thick', 'disc_r5', 'black_5x5', 'white_8', 'alpha_white_on_clear', 'edge_frame']) add(png(n), 'trace', {blackOnWhite: false});
// colours, background, size
for (const n of ['sq2_in4', 'glyph_B', 'three_discs']) {
  for (const o of [{color: 'red'}, {color: '#00ff00', background: '#000080'}, {background: 'yellow'}, {color: 'auto', blackOnWhite: false}, {color: 'transparent'}, {background: 'transparent'}, {color: 'rgb(1,2,3)', background: 'none'}])
    add(png(n), 'trace', o);
  for (const o of [{width: 100}, {height: 50}, {width: 30, height: 45}, {width: 7.5}, {width: 0}, {width: -10}]) add(png(n), 'trace', o);
}
// Potrace class methods
for (const n of ['sq2_in4', 'glyph_A', 'ring_thick', 'three_discs', 'white_8', 'disc_r12', 'L_shape']) {
  add(png(n), 'Potrace.getSVG', {});
  add(png(n), 'Potrace.getPathTag', {}, []);
  add(png(n), 'Potrace.getPathTag', {}, ['red']);
  add(png(n), 'Potrace.getPathTag', {}, ['auto']);
  add(png(n), 'Potrace.getPathTag', {blackOnWhite: false}, ['auto']);
  add(png(n), 'Potrace.getPathTag', {}, ['#123456', {x: 2, y: 0.5}]);
  add(png(n), 'Potrace.getPathTag', {}, ['blue', {x: 0.0625, y: 0.1875}]);
  add(png(n), 'Potrace.getPathTag', {color: 'green'}, []);
  add(png(n), 'Potrace.getSymbol', {}, ['traced-image']);
  add(png(n), 'Potrace.getSymbol', {color: 'red', background: 'blue', width: 40}, ['sym']);
}
// ---- posterize
const PZ = ['squares_levels', 'three_discs', 'bands4', 'grad_h', 'grad_radial', 'blocks64', 'smooth96', 'hue_wheel', 'color_blocks48', 'glyph_A', 'alpha_semi_shapes', 'noise32'];
for (const n of PZ) {
  for (const o of [{}, {steps: 2}, {steps: 3}, {steps: 3, fillStrategy: 'mean'}, {steps: 3, fillStrategy: 'median'}, {steps: 4, fillStrategy: 'mean'},
    {rangeDistribution: 'equal'}, {steps: 3, rangeDistribution: 'equal'}, {steps: 5, rangeDistribution: 'equal', fillStrategy: 'median'}, {steps: 8, rangeDistribution: 'equal', fillStrategy: 'mean'},
    {threshold: 100}, {threshold: 200, steps: 3}, {threshold: 220}, {blackOnWhite: false, steps: 3}, {blackOnWhite: false, threshold: 60, steps: 3, rangeDistribution: 'equal'},
    {steps: [60, 120, 180]}, {steps: [180, 60, 120, 60], threshold: 100}, {steps: [30, 230], threshold: 128, fillStrategy: 'median'}, {steps: [40, 80, 160], blackOnWhite: false, threshold: 20},
    {steps: 3, background: '#fafafa', color: '#204060'}, {steps: 3, turdSize: 0, alphaMax: 0.5}, {steps: 12, rangeDistribution: 'equal', threshold: 240}])
    add(png(n), 'posterize', o);
}
for (const n of ['squares_levels', 'three_discs', 'glyph_A', 'smooth96']) {
  add(png(n), 'Posterizer.getSVG', {steps: 3});
  add(png(n), 'Posterizer.getSymbol', {steps: 3}, ['poster']);
  add(png(n), 'Posterizer.getSymbol', {steps: 2, color: 'red', background: 'blue'}, ['p2']);
  add(png(n), 'posterize', {steps: 3, fillStrategy: 'unknown-strategy'});
  add(png(n), 'posterize', {steps: 3, rangeDistribution: 'unknown-distribution'});
  add(png(n), 'posterize', {steps: 3, width: 99, height: 10});
  add(png(n), 'posterize', {steps: 1});
  add(png(n), 'posterize', {steps: 0});
  add(png(n), 'posterize', {steps: 2.5, rangeDistribution: 'equal'});
  add(png(n), 'posterize', {steps: [], threshold: 150});
}
add(png('squares_levels'), 'posterize', {steps: 5});
add(png('three_discs'), 'posterize', {steps: 5});
// extra variety
for (const n of ['noise16', 'noise32', 'smooth96', 'smooth200x150', 'composite256', 'grad_radial', 'hue_wheel']) for (const tp of TP) add(png(n), 'trace', {turnPolicy: tp});
for (const n of ['noise32', 'smooth200x150', 'composite256', 'blocks64', 'grad_diag']) for (const th of [32, 96, 160, 224]) { add(png(n), 'trace', {threshold: th}); add(png(n), 'trace', {threshold: th, blackOnWhite: false, turdSize: 0}); }
for (const n of ['smooth96', 'noise16', 'composite256', 'glyph_pct', 'word_text']) for (const o of [{alphaMax: 0}, {alphaMax: 0.6}, {alphaMax: 1.3334}, {optCurve: false}, {optTolerance: 0}, {optTolerance: 1}, {turdSize: 0, alphaMax: 0.8, optTolerance: 0.4}]) add(png(n), 'trace', o);
for (const n of ['smooth200x150', 'composite256', 'grad_diag', 'ramp_256x4', 'noise16', 'word_contour']) for (const o of [{}, {steps: 2}, {steps: 3}, {steps: 3, fillStrategy: 'median'}, {threshold: 180, steps: 4, fillStrategy: 'mean'}, {rangeDistribution: 'equal', steps: 6}, {blackOnWhite: false}, {steps: [50, 100, 150, 200], fillStrategy: 'mean'}]) add(png(n), 'posterize', o);
for (const n of JPEGS) for (const o of [{turdSize: 0}, {turnPolicy: 'majority'}, {blackOnWhite: false, threshold: 100}]) add(n + '.jpg', 'trace', o);
for (const n of JPEGS) for (const o of [{}, {rangeDistribution: 'equal', fillStrategy: 'mean'}]) add(n + '.jpg', 'posterize', o);
for (const n of ALPHA) for (const o of [{threshold: 128}, {threshold: 250}, {blackOnWhite: false, threshold: 10}]) add(png(n), 'trace', o);
for (const n of ALPHA) for (const o of [{steps: 3}, {steps: [64, 128, 192]}]) add(png(n), 'posterize', o);
// errors
for (const o of [{turnPolicy: 'diagonal'}, {threshold: 300}, {threshold: -2}, {optCurve: 'yes'}]) { add(png('sq2_in4'), 'trace', o); add(png('sq2_in4'), 'posterize', o); }
for (const o of [{steps: -1}, {steps: 256}, {steps: '3'}, {fillStrategy: 'spread', steps: 3}]) add(png('sq2_in4'), 'posterize', o);

function run(c) {
  return new Promise((resolve) => {
    const file = abs(c.image); uncaught = null; let done = false;
    const finish = (r) => { if (!done) { done = true; resolve(r); } };
    const timer = setTimeout(() => finish(uncaught ? {error: (uncaught.constructor && uncaught.constructor.name) + ': ' + uncaught.message, async: true} : {error: 'no result'}), 60000);
    const watch = setInterval(() => { if (uncaught) { clearInterval(watch); clearTimeout(timer); finish({error: (uncaught.constructor && uncaught.constructor.name) + ': ' + uncaught.message, async: true}); } }, 20);
    const ok = (out) => { clearInterval(watch); clearTimeout(timer); finish({out}); };
    const bad = (e, sync) => { clearInterval(watch); clearTimeout(timer); finish({error: (e.constructor && e.constructor.name) + ': ' + e.message, ...(sync ? {sync: true} : {})}); };
    try {
      if (c.api === 'trace' || c.api === 'posterize') {
        potrace[c.api](file, c.options, (err, svg) => err ? bad(err) : ok(svg));
      } else {
        const [cls, method] = c.api.split('.');
        const inst = new potrace[cls](c.options);
        inst.loadImage(file, function (err) {
          if (err) return bad(err);
          try { ok(inst[method](...(c.args || []))); } catch (e) { bad(e, true); }
        });
      }
    } catch (e) { bad(e, true); }
  });
}

(async () => {
  const lines = [];
  let i = 0;
  for (const c of cases) {
    process.stderr.write("CASE " + i + " " + c.image + " " + c.api + " " + JSON.stringify(c.options) + "\n"); const r = await run(c);
    const rec = {image: c.image, api: c.api, options: c.options};
    if (c.args) rec.args = c.args;
    if ('out' in r) rec.out = r.out; else { rec.out = null; rec.error = r.error; rec.thrown = r.sync ? 'sync' : (r.async ? 'async-uncaught' : 'callback'); }
    lines.push(JSON.stringify(rec));
    if (++i % 100 === 0) process.stderr.write(`${i}/${cases.length}\n`);
  }
  fs.writeFileSync(OUT, lines.join('\n') + '\n');
  console.log('cases', cases.length);
})();
