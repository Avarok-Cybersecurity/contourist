'use strict';
// The one table of options and constants. Defaults, validation keys and the TypeScript
// declarations (scripts/gen-types.mjs writes index.d.ts from it) all derive from here.

const TURN_POLICIES = ['black', 'white', 'left', 'right', 'minority', 'majority'];

const POTRACE_CONSTANTS = {
  COLOR_AUTO: 'auto',
  COLOR_TRANSPARENT: 'transparent',
  THRESHOLD_AUTO: -1,
  TURNPOLICY_BLACK: 'black',
  TURNPOLICY_WHITE: 'white',
  TURNPOLICY_LEFT: 'left',
  TURNPOLICY_RIGHT: 'right',
  TURNPOLICY_MINORITY: 'minority',
  TURNPOLICY_MAJORITY: 'majority',
};

const POSTERIZER_CONSTANTS = Object.assign({}, POTRACE_CONSTANTS, {
  STEPS_AUTO: -1,
  FILL_SPREAD: 'spread',
  FILL_DOMINANT: 'dominant',
  FILL_MEDIAN: 'median',
  FILL_MEAN: 'mean',
  RANGES_AUTO: 'auto',
  RANGES_EQUAL: 'equal',
});

// [name, default, TypeScript type, description]
const POTRACE_OPTIONS = [
  ['turnPolicy', 'minority', "'black' | 'white' | 'left' | 'right' | 'minority' | 'majority'", 'How ambiguous diagonal pixel pairs are resolved while finding outlines.'],
  ['turdSize', 2, 'number', 'Outlines enclosing at most this many pixels are dropped.'],
  ['alphaMax', 1, 'number', 'Corner threshold: lower values give more sharp corners.'],
  ['optCurve', true, 'boolean', 'Join adjacent Bezier segments where the result stays within optTolerance.'],
  ['optTolerance', 0.2, 'number', 'How far a joined curve may stray from the curves it replaces.'],
  ['threshold', -1, 'number', 'Luminance threshold 0..255, or -1 (THRESHOLD_AUTO) to choose one from the histogram.'],
  ['blackOnWhite', true, 'boolean', 'Trace dark pixels (true) or light pixels (false).'],
  ['color', 'auto', 'string', "Fill colour; 'auto' is black, or white when blackOnWhite is false."],
  ['background', 'transparent', 'string', "Background rectangle fill; 'transparent' prints no rectangle."],
  ['width', null, 'number | null', 'Output width; x coordinates are scaled to it.'],
  ['height', null, 'number | null', 'Output height; y coordinates are scaled to it.'],
];

// Changing these alters only the printed fill, so the traced paths stay valid.
const FILL_ONLY_OPTIONS = ['color', 'background'];

const POSTERIZER_OPTIONS = [
  ['threshold', -1, 'number', 'Threshold of the widest layer, or -1 (THRESHOLD_AUTO).'],
  ['blackOnWhite', true, 'boolean', 'Layers of dark pixels (true) or light pixels (false).'],
  ['steps', -1, 'number | number[]', 'Number of layers, an explicit list of thresholds, or -1 (STEPS_AUTO, by omitting it).'],
  ['background', 'transparent', 'string', "Background rectangle fill; 'transparent' prints no rectangle."],
  ['fillStrategy', 'dominant', "'spread' | 'dominant' | 'median' | 'mean'", 'How each layer chooses its colour.'],
  ['rangeDistribution', 'auto', "'auto' | 'equal'", 'How the layer thresholds are spread.'],
];

const ERRORS = {
  turnPolicy: "Bad turnPolicy value. Allowed values are: 'black', 'white', 'left', 'right', 'minority', 'majority'",
  threshold: 'Bad threshold value. Expected to be an integer in range 0..255',
  optCurve: "'optCurve' must be Boolean",
  steps: "Bad 'steps' value",
  notLoaded: 'Image should be loaded first',
  superseded: 'Another image was loaded instead',
  spread: "Cannot read properties of null (reading 'getStats')",
  manyLevels: '[Warning]: Threshold computation for more than 5 levels may take a long time',
};

function defaults(table) {
  const out = {};
  for (const [name, value] of table) out[name] = value;
  return out;
}

module.exports = {
  TURN_POLICIES,
  POTRACE_CONSTANTS,
  POSTERIZER_CONSTANTS,
  POTRACE_OPTIONS,
  FILL_ONLY_OPTIONS,
  POSTERIZER_OPTIONS,
  ERRORS,
  potraceDefaults: () => defaults(POTRACE_OPTIONS),
  posterizerDefaults: () => defaults(POSTERIZER_OPTIONS),
};
