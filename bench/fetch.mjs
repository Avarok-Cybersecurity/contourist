// Fills bench/inputs/: downloads the files bench/inputs.json lists and checks their SHA-256,
// and draws the generated ones. The directory is not committed.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Jimp = require('jimp');
const { rng } = require('../compat/differential/cases.js');
const dir = new URL('./inputs/', import.meta.url);
const list = JSON.parse(readFileSync(new URL('./inputs.json', import.meta.url), 'utf8'));
mkdirSync(dir, { recursive: true });

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

for (const item of list.fetched) {
  const target = new URL(item.file, dir);
  if (existsSync(target) && sha256(readFileSync(target)) === item.sha256) continue;
  const response = await fetch(item.url, { headers: { 'user-agent': 'contourist-bench/0.1' } });
  if (!response.ok) throw new Error(`${item.url}: HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (sha256(bytes) !== item.sha256) throw new Error(`${item.file}: checksum mismatch`);
  writeFileSync(target, bytes);
}

// Shapes: filled discs, rings and bars on white, like a scanned drawing.
function shapes(img, r) {
  const { width: w, height: h, data } = img.bitmap;
  const items = Array.from({ length: 60 }, () => ({
    x: r.next() * w, y: r.next() * h, rad: 8 + r.next() * w / 10, ring: r.chance(0.4), v: r.int(0, 120),
  }));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 255;
      for (const s of items) {
        const d = Math.hypot(x - s.x, y - s.y);
        if (s.ring ? Math.abs(d - s.rad) < 4 : d < s.rad) v = s.v;
      }
      if ((x + 3 * y) % 97 < 3) v = 40;
      data.fill(v, 4 * (y * w + x), 4 * (y * w + x) + 3);
    }
  }
}

// Gradient: a smooth two-axis colour field with grain, like a soft photograph.
function gradient(img, r) {
  const { width: w, height: h, data } = img.bitmap;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = 4 * (y * w + x);
      const g = 128 + 100 * Math.sin(x / 37) * Math.cos(y / 23) + r.int(-12, 12);
      data[i] = Math.max(0, Math.min(255, g + 30));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, 255 - g));
    }
  }
}

for (const item of list.generated) {
  const target = new URL(item.file, dir);
  const img = new Jimp(item.width, item.height, 0xffffffff);
  (item.kind === 'drawing' ? shapes : gradient)(img, rng(item.seed));
  const mime = item.file.endsWith('.png') ? Jimp.MIME_PNG : Jimp.MIME_JPEG;
  writeFileSync(target, await img.quality(85).getBufferAsync(mime));
}
console.log(`bench inputs ready: ${list.fetched.length + list.generated.length} files`);
