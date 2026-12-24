// Generates the golden input images (all drawn by the spec author's own code).
const Jimp = require('jimp');
const fs = require('fs');
const path = require('path');

function mk(w, h, f) {
  const img = new Jimp(w, h, 0x00000000);
  const d = img.bitmap.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const [r, g, b, a] = f(x, y);
    const i = (y * w + x) * 4;
    d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a === undefined ? 255 : a;
  }
  return img;
}
const BLACK = [0, 0, 0, 255], WHITE = [255, 255, 255, 255];
function art(rows, fg = BLACK, bg = WHITE) {
  return mk(rows[0].length, rows.length, (x, y) => rows[y][x] === '#' ? fg : bg);
}
function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1103515245 + 12345) >>> 0; return s / 4294967296; }; }

// 5x7 glyphs drawn by the spec author
const FONT = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  G: ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.###.'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  '%': ['##..#', '##.#.', '...#.', '..#..', '.#...', '.#.##', '#..##'],
};
function glyphRows(text, scale, pad) {
  const gw = 5 * scale, gh = 7 * scale, gap = scale;
  const W = pad * 2 + text.length * gw + (text.length - 1) * gap, H = pad * 2 + gh;
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) {
      const gx = x - pad, gy = y - pad;
      let on = false;
      if (gx >= 0 && gy >= 0 && gy < gh) {
        const k = Math.floor(gx / (gw + gap)), off = gx % (gw + gap);
        if (k < text.length && off < gw) on = FONT[text[k]][Math.floor(gy / scale)][Math.floor(off / scale)] === '#';
      }
      row += on ? '#' : '.';
    }
    rows.push(row);
  }
  return rows;
}
function disc(n, cx, cy, r) { return mk(n, n, (x, y) => ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) ? BLACK : WHITE); }
function gray(v, a = 255) { return [v, v, v, a]; }

function build() {
  const I = {};
  // tiny crafted bitmaps
  I.dot1 = art(['#']);
  I.white1 = art(['.']);
  I.dot_in3 = art(['...', '.#.', '...']);
  I.pair_h = art(['.....', '.##..', '.....']);
  I.sq2_in4 = art(['....', '.##.', '.##.', '....']);
  I.sq3_in5 = art(['.....', '.###.', '.###.', '.###.', '.....']);
  I.sq4_in6 = art(['......', '.####.', '.####.', '.####.', '.####.', '......']);
  I.rect_3x6 = art(['.......', '.#####.', '.#####.', '.#####.', '.......']);
  I.L_shape = art(['......', '.#....', '.#....', '.#....', '.####.', '......']);
  I.L_thick = art(['........', '.##.....', '.##.....', '.##.....', '.######.', '.######.', '........']);
  I.T_shape = art(['.......', '.#####.', '...#...', '...#...', '...#...', '.......']);
  I.plus = art(['.......', '...#...', '...#...', '.#####.', '...#...', '...#...', '.......']);
  I.ring5 = art(['.......', '.#####.', '.#...#.', '.#...#.', '.#...#.', '.#####.', '.......']);
  I.ring_hole1 = art(['.....', '.###.', '.#.#.', '.###.', '.....']);
  I.ring_thick = art(['.........', '.#######.', '.#######.', '.##...##.', '.##...##.', '.##...##.', '.#######.', '.#######.', '.........']);
  I.nested = art(['...........', '.#########.', '.#.......#.', '.#.#####.#.', '.#.#...#.#.', '.#.#.#.#.#.', '.#.#...#.#.', '.#.#####.#.', '.#.......#.', '.#########.', '...........']);
  I.checker2 = art(['......', '.#.#..', '..#.#.', '.#.#..', '..#.#.', '......']);
  I.checker_blocks = art(['........', '.##..##.', '.##..##.', '...##...', '...##...', '.##..##.', '.##..##.', '........']);
  I.diag_blocks = art(['......', '.##...', '.##...', '...##.', '...##.', '......']);
  I.anti_blocks = art(['......', '...##.', '...##.', '.##...', '.##...', '......']);
  I.diag_pixels = art(['....', '.#..', '..#.', '....']);
  I.stairs = art(['..........', '.#........', '.##.......', '.###......', '.####.....', '.#####....', '.######...', '.#######..', '..........']);
  I.stairs_thin = art(['.........', '.#.......', '..#......', '...#.....', '....#....', '.....#...', '......#..', '.........']);
  I.stairs_2 = art(['............', '.##.........', '.####.......', '...####.....', '.....####...', '.......####.', '............']);
  I.triangle = mk(20, 20, (x, y) => (y >= 2 && y < 18 && Math.abs(x + 0.5 - 10) <= (y - 2) * 0.5) ? BLACK : WHITE);
  I.disc_r2 = disc(8, 4, 4, 2.2);
  I.disc_r3 = disc(10, 5, 5, 3);
  I.disc_r5 = disc(14, 7, 7, 5);
  I.disc_r8 = disc(20, 10, 10, 8);
  I.disc_r12 = disc(28, 14, 14, 12);
  I.annulus = mk(30, 30, (x, y) => { const d = Math.hypot(x + 0.5 - 15, y + 0.5 - 15); return d <= 12 && d >= 6 ? BLACK : WHITE; });
  I.speckles = mk(24, 24, (x, y) => { const r = rng(x * 131 + y * 977 + 5)(); return r < 0.12 ? BLACK : WHITE; });
  I.blob_sizes = art(['................', '.#..##..###.....', '....##..###.....', '........###.....', '.####...........', '.####....#####..', '.####....#####..', '.####....#####..', '.........#####..', '.........#####..', '................']);
  // image-edge cases (the linear-index wrap behaviour)
  I.black_2x2 = art(['##', '##']);
  I.black_3x2 = art(['###', '###']);
  I.black_5x5 = mk(5, 5, () => BLACK);
  I.black_16 = mk(16, 16, () => BLACK);
  I.white_8 = mk(8, 8, () => WHITE);
  I.edge_row = art(['....', '####', '....']);
  I.edge_col = art(['.#.', '.#.', '.#.']);
  I.edge_wrap_pair = art(['...#', '#...', '....']);
  I.edge_right_block = art(['......', '....##', '....##', '......']);
  I.edge_left_block = art(['......', '##....', '##....', '......']);
  I.edge_corners = art(['#....#', '......', '......', '#....#']);
  I.edge_frame = art(['######', '#....#', '#....#', '######']);
  I.line_1x9 = art(['.#######.']);
  I.line_9x1 = art(['.', '#', '#', '#', '#', '#', '#', '#', '.']);
  // glyphs
  I.glyph_A = art(glyphRows('A', 4, 3));
  I.glyph_B = art(glyphRows('B', 4, 3));
  I.glyph_G = art(glyphRows('G', 4, 3));
  I.glyph_R = art(glyphRows('R', 3, 2));
  I.glyph_8 = art(glyphRows('8', 4, 3));
  I.glyph_pct = art(glyphRows('%', 4, 3));
  I.glyph_q = art(glyphRows('?', 2, 2));
  I.word_contour = art(glyphRows('CONTOUR', 3, 4));
  I.word_text = art(glyphRows('TEXT', 2, 2));
  I.word_knox_inv = art(glyphRows('KNOX', 3, 3), WHITE, BLACK);
  // gradients and levels
  I.ramp_256x4 = mk(256, 4, (x) => gray(x));
  I.grad_h = mk(64, 16, (x) => gray(Math.round(x * 255 / 63)));
  I.grad_v = mk(16, 64, (x, y) => gray(Math.round(y * 255 / 63)));
  I.grad_radial = mk(48, 48, (x, y) => gray(Math.min(255, Math.round(Math.hypot(x - 23.5, y - 23.5) * 8))));
  I.grad_diag = mk(40, 40, (x, y) => gray(Math.round((x + y) * 255 / 78)));
  I.bands4 = mk(40, 16, (x) => gray([20, 90, 160, 230][Math.floor(x / 10)]));
  I.squares_levels = mk(53, 5, (x, y) => { if (y < 1 || y > 3 || x < 1) return WHITE; const k = Math.floor((x - 1) / 4); if ((x - 1) % 4 === 3) return WHITE; return gray([0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220, 240][k]); });
  I.three_discs = mk(48, 20, (x, y) => { for (const [cx, v] of [[8, 30], [24, 110], [40, 190]]) if (Math.hypot(x + 0.5 - cx, y + 0.5 - 10) <= 7) return gray(v); return WHITE; });
  // noise
  for (const [n, sz, seed] of [['noise16', 16, 1], ['noise32', 32, 2], ['noise64', 64, 3]]) { const r = rng(seed); I[n] = mk(sz, sz, () => gray(Math.floor(r() * 256))); }
  { const r = rng(9); I.binary_noise32 = mk(32, 32, () => r() < 0.5 ? BLACK : WHITE); }
  { const r = rng(10); const cells = Array.from({length: 64}, () => Math.floor(r() * 256)); I.blocks64 = mk(64, 64, (x, y) => gray(cells[Math.floor(y / 8) * 8 + Math.floor(x / 8)])); }
  { const r = rng(11); const cells = Array.from({length: 36}, () => [Math.floor(r() * 256), Math.floor(r() * 256), Math.floor(r() * 256)]); I.color_blocks48 = mk(48, 48, (x, y) => [...cells[Math.floor(y / 8) * 6 + Math.floor(x / 8)], 255]); }
  { // smooth value noise, photo-like
    const r = rng(12); const G = 9; const grid = Array.from({length: G * G}, () => r() * 255);
    const at = (gx, gy) => grid[Math.min(G - 1, gy) * G + Math.min(G - 1, gx)];
    const smooth = (w, h, sc) => mk(w, h, (x, y) => { const fx = x / sc, fy = y / sc; const x0 = Math.floor(fx), y0 = Math.floor(fy); const tx = fx - x0, ty = fy - y0; const v = at(x0, y0) * (1 - tx) * (1 - ty) + at(x0 + 1, y0) * tx * (1 - ty) + at(x0, y0 + 1) * (1 - tx) * ty + at(x0 + 1, y0 + 1) * tx * ty; return gray(Math.round(v)); });
    I.smooth96 = smooth(96, 96, 12);
    I.smooth200x150 = smooth(200, 150, 25);
  }
  // colour
  I.rgb_primaries = mk(30, 10, (x) => [[255, 0, 0, 255], [0, 255, 0, 255], [0, 0, 255, 255]][Math.floor(x / 10)]);
  I.hue_wheel = mk(48, 48, (x, y) => { const a = Math.atan2(y - 23.5, x - 23.5) / (2 * Math.PI) + 0.5; const d = Math.hypot(x - 23.5, y - 23.5); if (d > 22) return WHITE; const h = a * 6, i = Math.floor(h) % 6, f = h - Math.floor(h); const c = [[1, f, 0], [1 - f, 1, 0], [0, 1, f], [0, 1 - f, 1], [f, 0, 1], [1, 0, 1 - f]][i]; return [Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255), 255]; });
  // transparency
  I.alpha_disc = mk(20, 20, (x, y) => Math.hypot(x + 0.5 - 10, y + 0.5 - 10) <= 7 ? BLACK : [0, 0, 0, 0]);
  I.alpha_grad = mk(64, 8, (x) => [0, 0, 0, Math.round(x * 255 / 63)]);
  I.alpha_red_grad = mk(64, 8, (x) => [255, 0, 0, Math.round(x * 255 / 63)]);
  I.alpha_semi_shapes = mk(40, 20, (x, y) => { if (Math.hypot(x + 0.5 - 10, y + 0.5 - 10) <= 7) return [0, 0, 0, 128]; if (x >= 24 && x < 36 && y >= 4 && y < 16) return [0, 0, 255, 200]; return [255, 255, 255, 0]; });
  I.alpha_white_on_clear = mk(16, 16, (x, y) => (x > 3 && x < 12 && y > 3 && y < 12) ? [255, 255, 255, 255] : [0, 0, 0, 0]);
  // larger composite
  I.composite256 = mk(256, 256, (x, y) => {
    if (Math.hypot(x - 70, y - 70) <= 50) return gray(20);
    if (Math.hypot(x - 180, y - 90) <= 40 && Math.hypot(x - 180, y - 90) >= 20) return gray(90);
    if (x > 30 && x < 120 && y > 150 && y < 230) return gray(Math.round((x - 30) * 2.5));
    if (y > 160 && y < 240 && x > 140 && x < 240 && Math.abs((x - 190) + (y - 200)) < 12) return gray(160);
    return gray(245);
  });
  return I;
}

module.exports = { build, mk, art, glyphRows, rng };

if (require.main === module) {
  const out = process.argv[2];
  fs.mkdirSync(out, {recursive: true});
  const I = build();
  (async () => {
    for (const [name, img] of Object.entries(I)) await img.writeAsync(path.join(out, name + '.png'));
    // JPEG inputs encoded by the spec author (jpeg-js through Jimp)
    for (const [name, q] of [['glyph_A', 90], ['word_contour', 85], ['grad_h', 90], ['three_discs', 75], ['smooth96', 80], ['color_blocks48', 70], ['squares_levels', 95], ['disc_r12', 60], ['blocks64', 90], ['hue_wheel', 85]]) {
      await I[name].clone().quality(q).writeAsync(path.join(out, `${name}_q${q}.jpg`));
    }
    console.log('images', Object.keys(I).length);
  })();
}
