'use strict';
// The Posterizer's pure rules, at the precision potrace prints them.
const test = require('node:test');
const assert = require('node:assert/strict');
const stops = require('../js/stops');

test('equal stops keep potrace\'s exact doubles', () => {
  assert.deepEqual(stops.equal(107, 6, false), [107, 131.66666666666666, 156.33333333333331, 181, 205.66666666666666, 230.33333333333334]);
  assert.deepEqual(stops.equal(230, 7, true).slice(0, 2), [229.99999999999997, 197.1428571428571]);
  assert.deepEqual(stops.equal(9, 7, false).slice(0, 2), [9, 44.14285714285711]);
  assert.deepEqual(stops.equal(200, 2.5, true), [200, 120]);
  assert.deepEqual(stops.equal(0, 0, true), []);
  assert.deepEqual(stops.equal(0, 3, true), [0, 0, 0]);
});

test('the clamp compares against the rounded limit', () => {
  // Layer 1, range [181, 255], light on dark: the limit is 181 + 74 * 0.1 = 188.4, rounded 188.
  assert.equal(stops.intensity(188.2, 1, 181, 255, false), 188.2 / 255);
  assert.equal(stops.intensity(187.9, 1, 181, 255, false), 188 / 255);
  // Dark on light, range [45, 88]: mirrored limit 167 + 43 * 0.1 = 171.3, rounded 171.
  assert.equal(stops.intensity(83.85, 1, 45, 88, true), (255 - 83.85) / 255);
  assert.equal(stops.intensity(84.5, 1, 45, 88, true), 171 / 255);
  assert.equal(stops.intensity(84.5, 0, 45, 88, true), (255 - 84.5) / 255, 'the first layer is never clamped');
  assert.equal(stops.intensity(-1, 2, 0, 9, true), 0);
});
