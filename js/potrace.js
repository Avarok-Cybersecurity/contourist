'use strict';
// The Potrace class: one image, traced at one threshold, printed as one path.
const engine = require('./engine');
const Bitmap = require('./bitmap');
const svg = require('./svg');
const { decode } = require('./load');
const { TURN_POLICIES, POTRACE_CONSTANTS, POTRACE_OPTIONS, ERRORS, potraceDefaults } = require('./options');

function Potrace(options) {
  if (!(this instanceof Potrace)) throw new TypeError('this.setParameters is not a function');
  this._luminanceData = null;
  this._pathlist = [];
  this._imageLoadingIdentifier = null;
  this._imageLoaded = false;
  this._processed = false;
  this._params = potraceDefaults();
  if (options) this.setParameters(options);
}

Object.assign(Potrace, POTRACE_CONSTANTS);

function effectiveThreshold(potrace) {
  const t = potrace._params.threshold;
  if (t !== -1) return t;
  const histogram = potrace._luminanceData.histogram();
  return engine.autoThreshold(histogram._counts(), histogram.pixels);
}

function render(potrace, sx, sy) {
  const d = engine.pathData(potrace._luminanceData, potrace._params, effectiveThreshold(potrace), sx, sy);
  potrace._processed = true;
  return d;
}

Potrace.prototype = {
  // Tracing runs in the core on every render, so there is no intermediate path list to build.
  _bmToPathlist() {
    this._processed = true;
  },
  _processPath() {
    this._processed = true;
  },
  _validateParameters(params) {
    if (params.turnPolicy && TURN_POLICIES.indexOf(params.turnPolicy) === -1) {
      throw new Error(ERRORS.turnPolicy);
    }
    const t = params.threshold;
    if (t != null && t !== -1 && !(typeof t === 'number' && t >= 0 && t <= 255)) {
      throw new Error(ERRORS.threshold);
    }
    if (params.optCurve != null && typeof params.optCurve !== 'boolean') {
      throw new Error(ERRORS.optCurve);
    }
  },
  _processLoadedImage(image) {
    const { width, height, data } = image.bitmap;
    const bitmap = new Bitmap(width, height);
    bitmap.data.set(engine.luminanceOfRgba(data.subarray(0, bitmap.size * 4)));
    this._luminanceData = bitmap;
    this._imageLoaded = true;
    this._processed = false;
  },
  loadImage(target, callback) {
    const id = {};
    this._imageLoadingIdentifier = id;
    decode(target, (err, image) => {
      if (this._imageLoadingIdentifier !== id) {
        callback.call(this, new Error(ERRORS.superseded));
        return;
      }
      this._imageLoadingIdentifier = null;
      if (err) {
        callback.call(this, err);
        return;
      }
      this._processLoadedImage(image);
      callback.call(this, null);
    });
  },
  setParameters(newParams) {
    this._validateParameters(newParams);
    for (const [key] of POTRACE_OPTIONS) {
      if (newParams.hasOwnProperty(key)) this._params[key] = newParams[key];
    }
    this._processed = false;
  },
  getPathTag(fillColor, scale) {
    if (!this._imageLoaded) throw new Error(ERRORS.notLoaded);
    const fill = arguments.length === 0 || fillColor === 'auto'
      ? svg.resolveColor(this._params.color, this._params.blackOnWhite)
      : String(fillColor);
    const sx = scale ? scale.x : 1;
    const sy = scale ? scale.y : 1;
    return svg.pathElement(render(this, sx, sy), fill);
  },
  getSymbol(id) {
    const width = this._luminanceData.width;
    const height = this._luminanceData.height;
    return svg.symbol(width, height, String(id), [svg.pathElement(render(this, 1, 1), '')]);
  },
  getSVG() {
    const width = this._luminanceData.width;
    const height = this._luminanceData.height;
    const p = this._params;
    const w = p.width ? p.width : width;
    const h = p.height ? p.height : height;
    const tag = svg.pathElement(render(this, w / width, h / height), svg.resolveColor(p.color, p.blackOnWhite));
    return svg.document(String(w), String(h), p.background, [tag]);
  },
};

module.exports = Potrace;
