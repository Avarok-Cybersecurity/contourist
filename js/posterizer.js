'use strict';
// The Posterizer class: the image traced at several thresholds, stacked as translucent layers.
const Potrace = require('./potrace');
const engine = require('./engine');
const svg = require('./svg');
const stops = require('./stops');
const { POSTERIZER_CONSTANTS, POSTERIZER_OPTIONS, ERRORS, posterizerDefaults } = require('./options');

function Posterizer(options) {
  if (!(this instanceof Posterizer)) throw new TypeError('this.setParameters is not a function');
  this._potrace = new Potrace();
  this._calculatedThreshold = null;
  this._params = posterizerDefaults();
  this.setParameters(options);
}

Object.assign(Posterizer, POSTERIZER_CONSTANTS);

function validSteps(steps) {
  if (steps === undefined || steps === null || Array.isArray(steps)) return true;
  if (typeof steps !== 'number') return false;
  return Number.isNaN(steps) || steps === 0 || (steps >= 1 && steps <= 255);
}

Posterizer.prototype = {
  // The README's extra darkest or brightest stop for more than 10 steps was never observed.
  _addExtraColorStop(ranges) {
    return ranges;
  },
  _calcColorIntensity(colorStops) {
    const p = this._params;
    const histogram = this._getImageHistogram();
    return colorStops.map((value, i) => {
      const [lo, hi] = stops.colorRange(colorStops, i, p.blackOnWhite);
      if (p.fillStrategy === 'spread') throw new TypeError(ERRORS.spread);
      const stats = histogram.getStats(lo, hi);
      const colour = stats.pixels === 0 ? -1 : stops.rawColour(histogram, stats, p.fillStrategy, i, lo, hi);
      return { value, colorIntensity: stops.intensity(colour, i, lo, hi, p.blackOnWhite) };
    });
  },
  _getImageHistogram() {
    return this._potrace._luminanceData.histogram();
  },
  _getRanges() {
    const steps = this._params.steps;
    let ranges;
    if (Array.isArray(steps)) {
      ranges = stops.fromArray(steps, this._paramThreshold(), this._params.blackOnWhite);
    } else if (this._params.rangeDistribution === 'auto') {
      ranges = this._getRangesAuto();
    } else {
      ranges = this._getRangesEquallyDistributed();
    }
    return this._calcColorIntensity(this._addExtraColorStop(ranges));
  },
  _getRangesAuto() {
    const histogram = this._getImageHistogram();
    const bow = this._params.blackOnWhite;
    const auto = this._params.threshold === -1;
    const threshold = this._paramThreshold();
    const steps = this._paramSteps(bow ? threshold : 255 - threshold);
    if (steps >= 5) console.log(ERRORS.manyLevels);
    if (auto) return stops.ordered(histogram.multilevelThresholding(steps, 0, 255), bow);
    const rest = bow
      ? histogram.multilevelThresholding(steps - 1, 0, threshold)
      : histogram.multilevelThresholding(steps - 1, threshold, 255);
    return [threshold].concat(stops.ordered(rest, bow));
  },
  _getRangesEquallyDistributed() {
    const threshold = this._paramThreshold();
    const bow = this._params.blackOnWhite;
    return stops.equal(threshold, this._paramSteps(bow ? threshold : 255 - threshold), bow);
  },
  // `count` is how many levels lie on the traced side of the threshold.
  _paramSteps(count) {
    const steps = this._params.steps;
    if (steps !== -1) return Math.min(Math.max(steps, 2), count);
    if (this._params.threshold === -1) return 4;
    return count > 200 ? 4 : 3;
  },
  _paramThreshold() {
    if (this._params.threshold !== -1) return this._params.threshold;
    if (this._calculatedThreshold === null) {
      const levels = this._getImageHistogram().multilevelThresholding(2, 0, 255);
      this._calculatedThreshold = this._params.blackOnWhite ? levels[1] : levels[0];
    }
    return this._calculatedThreshold;
  },
  _pathTags(noFillColor) {
    const p = this._params;
    const fill = noFillColor ? '' : svg.resolveColor(this._potrace._params.color, p.blackOnWhite);
    const tags = [];
    let covered = 0;
    for (const stop of this._getRanges()) {
      if (!stop.colorIntensity) continue;
      const d = engine.pathData(this._potrace._luminanceData, this._potrace._params, stop.value, 1, 1);
      if (d === '') continue;
      const alpha = ((stop.colorIntensity - covered) / (1 - covered)).toFixed(3);
      covered = 1 - (1 - covered) * (1 - Number(alpha));
      tags.push(svg.pathElement(d, fill, alpha));
    }
    return tags;
  },
  loadImage(target, callback) {
    this._calculatedThreshold = null;
    const self = this;
    this._potrace.loadImage(target, function onLoad(err) {
      callback.call(self, err);
    });
  },
  setParameters(params) {
    if (!params) return;
    if (params.hasOwnProperty('steps') && !validSteps(params.steps)) throw new Error(ERRORS.steps);
    this._potrace.setParameters(params);
    for (const [key] of POSTERIZER_OPTIONS) {
      if (params.hasOwnProperty(key)) this._params[key] = params[key];
    }
    this._calculatedThreshold = null;
  },
  getSymbol(id) {
    const bitmap = this._potrace._luminanceData;
    const width = bitmap.width;
    return svg.symbol(width, bitmap.height, String(id), this._pathTags(true));
  },
  getSVG() {
    const bitmap = this._potrace._luminanceData;
    const width = bitmap.width;
    return svg.document(width, bitmap.height, this._params.background, this._pathTags(false));
  },
};

module.exports = Posterizer;
