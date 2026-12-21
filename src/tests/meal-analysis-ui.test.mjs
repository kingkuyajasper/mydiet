import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  MYDIET_DESIGN_TOKENS,
  getFoodAnchor,
  buildFoodAnnotations,
  getMacroEnergyDistribution,
  getModelReportedSignals,
  formatApproximateWeight,
  getAnalysisMotionState,
} from '../lib/meal-analysis-ui.mjs';

const item = (id, boundingBox, overrides = {}) => ({
  id, name: id, nutrition: {calories: 100}, boundingBox, ...overrides,
});

test('design tokens expose the agreed dark/lime system and touch target', () => {
  assert.equal(MYDIET_DESIGN_TOKENS.color.canvas, '#050505');
  assert.equal(MYDIET_DESIGN_TOKENS.color.lime, '#B7F000');
  assert.equal(MYDIET_DESIGN_TOKENS.touchTarget, 44);
});

test('food anchor uses normalized box center and assigns a side', () => {
  assert.deepEqual(getFoodAnchor(item('steak', {x:0.1,y:0.2,width:0.2,height:0.4})), {
    x:0.2, y:0.4, side:'left',
  });
  assert.equal(getFoodAnchor(item('rice', {x:0.7,y:0.1,width:0.2,height:0.2})).side, 'right');
});

test('food anchor clamps boxes to image bounds', () => {
  assert.deepEqual(getFoodAnchor(item('edge', {x:0.9,y:0.9,width:0.4,height:0.4})), {
    x:0.95, y:0.95, side:'right',
  });
});

test('missing, malformed and zero-area boxes do not create pins', () => {
  assert.equal(getFoodAnchor(item('missing', null)), null);
  assert.equal(getFoodAnchor(item('zero', {x:0.2,y:0.2,width:0,height:0.2})), null);
  assert.equal(getFoodAnchor(item('bad', {x:NaN,y:0,width:0.2,height:0.2})), null);
});

test('annotation model skips missing locations but preserves stable IDs and order', () => {
  const result = buildFoodAnnotations([
    item('lower', {x:0.1,y:0.7,width:0.2,height:0.1}),
    item('unlocated', null),
    item('upper', {x:0.1,y:0.1,width:0.2,height:0.1}),
  ]);
  assert.deepEqual(result.map(entry => entry.id), ['upper', 'lower']);
  assert.equal(result[0].calories, 100);
});

test('macro energy uses 4/4/9 and rounds to exactly 100 percent', () => {
  assert.deepEqual(getMacroEnergyDistribution({proteinGrams:20,carbohydrateGrams:30,fatGrams:10}), {
    protein:29, carbs:43, fat:28,
  });
});

test('macro distribution returns null for zero or invalid inputs', () => {
  assert.equal(getMacroEnergyDistribution({proteinGrams:0,carbohydrateGrams:0,fatGrams:0}), null);
  assert.equal(getMacroEnergyDistribution({proteinGrams:-1,carbohydrateGrams:0,fatGrams:0}), null);
});

test('model-reported signals remain separate and invalid values remain unavailable', () => {
  assert.deepEqual(getModelReportedSignals({foodConfidence:0.84,portionConfidence:0.56}), {
    foodIdentification:84,
    portionEstimate:56,
    disclosure:'Model-reported signal; not independently calibrated.',
  });
  assert.equal(getModelReportedSignals({foodConfidence:1.2}).foodIdentification, null);
});

test('approximate weights are rounded to five grams and never fabricated', () => {
  assert.equal(formatApproximateWeight(128), '~130 g');
  assert.equal(formatApproximateWeight(123), '~125 g');
  assert.equal(formatApproximateWeight(null), null);
  assert.equal(formatApproximateWeight(0), null);
});

test('analysis motion is indeterminate only while the request is active', () => {
  assert.deepEqual(getAnalysisMotionState('analyzing'), {
    visible:true,label:'Analyzing meal',motion:'indeterminate-sweep',
  });
  assert.equal(getAnalysisMotionState('success').visible, false);
  assert.equal(getAnalysisMotionState('error').motion, 'none');
  assert.equal(getAnalysisMotionState('unknown').visible, false);
});
