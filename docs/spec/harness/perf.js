const Jimp = require('jimp'); const p = require('potrace'); const { mk, art, glyphRows, rng } = require('./images');
const now = () => Number(process.hrtime.bigint()) / 1e6;
function photo(w, h) { const r = rng(w * 7 + h); const G = 12; const grid = Array.from({length: (G + 1) * (G + 1)}, () => r() * 255); const sx = w / G, sy = h / G;
  return mk(w, h, (x, y) => { const fx = x / sx, fy = y / sy; const x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0; const at = (a, b) => grid[Math.min(G, b) * (G + 1) + Math.min(G, a)]; const v = at(x0, y0) * (1 - tx) * (1 - ty) + at(x0 + 1, y0) * tx * (1 - ty) + at(x0, y0 + 1) * (1 - tx) * ty + at(x0 + 1, y0 + 1) * tx * ty; return [v | 0, v | 0, v | 0, 255]; }); }
function lineart(w, h) { const rows = glyphRows('CONTOUR', 6, 10); const gh = rows.length, gw = rows[0].length; return mk(w, h, (x, y) => rows[y % gh][x % gw] === '#' ? [0, 0, 0, 255] : [255, 255, 255, 255]); }
const med = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
(async () => {
  for (const [kind, gen] of [['photo-like', photo], ['line-art', lineart]]) for (const [w, h] of [[256, 256], [640, 480], [1200, 630], [1920, 1080]]) {
    const buf = await gen(w, h).getBufferAsync(Jimp.MIME_PNG);
    const dec = [], tr = [], pz = []; let svgLen = 0, pzLen = 0;
    for (let k = 0; k < 5; k++) {
      let t0 = now(); const img = await Jimp.read(buf); dec.push(now() - t0);
      t0 = now(); const t = new p.Potrace(); t.loadImage(img, () => {}); const svg = t.getSVG(); tr.push(now() - t0); svgLen = svg.length;
      t0 = now(); const q = new p.Posterizer({steps: 3, rangeDistribution: 'equal'}); q.loadImage(img, () => {}); const s2 = q.getSVG(); pz.push(now() - t0); pzLen = s2.length;
    }
    console.log(`${kind} ${w}x${h} png=${buf.length}B decode=${med(dec).toFixed(1)}ms trace=${med(tr).toFixed(1)}ms (svg ${svgLen}B) posterize3eq=${med(pz).toFixed(1)}ms (svg ${pzLen}B)`);
  }
  // auto ranges cost (histogram only)
  const img = await Jimp.read(await photo(256, 256).getBufferAsync(Jimp.MIME_PNG));
  for (const steps of [2, 3, 4]) { const t0 = now(); const q = new p.Posterizer({steps}); q.loadImage(img, () => {}); q.getSVG(); console.log(`posterize auto ranges steps=${steps} 256x256: ${(now() - t0).toFixed(0)}ms`); }
  { const t0 = now(); const q = new p.Posterizer({}); q.loadImage(img, () => {}); q.getSVG(); console.log(`posterize defaults 256x256: ${(now() - t0).toFixed(0)}ms`); }
})();
