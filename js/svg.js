'use strict';
// Exact SVG text around the path data the core produces.

function pathElement(d, fill, opacity) {
  const prefix = opacity === undefined ? '<path ' : '<path fill-opacity="' + opacity + '" ';
  return prefix + 'd="' + d + '" stroke="none" fill="' + fill + '" fill-rule="evenodd"/>';
}

function document(width, height, background, elements) {
  let out = '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height +
    '" viewBox="0 0 ' + width + ' ' + height + '" version="1.1">';
  if (background !== 'transparent') {
    out += '\n\t<rect x="0" y="0" width="100%" height="100%" fill="' + background + '" />';
  }
  for (const element of elements) out += '\n\t' + element;
  return out + '\n</svg>';
}

function symbol(width, height, id, elements) {
  return '<symbol viewBox="0 0 ' + width + ' ' + height + '" id="' + id + '">' + elements.join('') + '</symbol>';
}

function resolveColor(color, blackOnWhite) {
  if (color === 'auto') return blackOnWhite ? 'black' : 'white';
  return color;
}

module.exports = { pathElement, document, symbol, resolveColor };
