// Generates the contourist mark: a staircase of pixels with one smooth contour drawn over it, a
// bitmap becoming a curve. Colours come from assets/palette.json (SSOT).
// Usage: node scripts/brand-mark.mjs   (writes assets/mark.svg and assets/mark-ondark.svg)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ASSETS = new URL('../assets/', import.meta.url);
const PIXELS = [
  [8, 44], [18, 44], [18, 34], [28, 34], [28, 24], [38, 24], [38, 14],
];
const PIXEL = 8;
const CONTOUR = 'M8 56 C 26 56, 34 8, 56 8';
const STROKE = 6;

export function markBody(colors) {
  const pixels = PIXELS.map(
    ([x, y]) => `<rect x="${x}" y="${y}" width="${PIXEL}" height="${PIXEL}" rx="1.5" fill="${colors.ink}" opacity="0.85"/>`,
  );
  const contour = `<path d="${CONTOUR}" fill="none" stroke="${colors.dye}" stroke-width="${STROKE}" stroke-linecap="round"/>`;
  return [...pixels, contour].join('\n  ');
}

export function loadPalette() {
  return JSON.parse(readFileSync(new URL('palette.json', ASSETS), 'utf8'));
}

function markSvg(colors, name) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="${name}">
  <title>${name}</title>
  ${markBody(colors)}
</svg>
`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const p = loadPalette();
  writeFileSync(new URL('mark.svg', ASSETS), markSvg(p.mark.light, p.name));
  writeFileSync(new URL('mark-ondark.svg', ASSETS), markSvg(p.mark.dark, p.name));
  console.log('wrote assets/mark.svg, assets/mark-ondark.svg');
}
