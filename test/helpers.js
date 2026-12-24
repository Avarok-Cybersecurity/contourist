'use strict';
// Small images built in memory with the package's own Jimp.
const Jimp = require('jimp');

/** A Jimp image from rows of '#' (black) and '.' (white). */
function image(rows) {
  const img = new Jimp(rows[0].length, rows.length, 0xffffffff);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '#') img.setPixelColor(0x000000ff, x, y);
  }));
  return img;
}

function pngBuffer(rows) {
  return image(rows).getBufferAsync(Jimp.MIME_PNG);
}

const SQUARE = ['....', '.##.', '.##.', '....'];

module.exports = { image, pngBuffer, SQUARE };
