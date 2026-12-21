import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assessMacroConsistency,assessMealMacroConsistency,calculateTotals,scaleNutrition} from '../lib/nutrition-core.mjs';
import {scoreFdcMatch} from '../lib/usda.mjs';

test('sums item-level nutrients deterministically',()=>{
  assert.deepEqual(calculateTotals([
    {nutrition:{calories:120,proteinGrams:12,carbohydrateGrams:8,fatGrams:4}},
    {nutrition:{calories:80,proteinGrams:6,carbohydrateGrams:10,fatGrams:3}}
  ]),{calories:200,proteinGrams:18,carbohydrateGrams:18,fatGrams:7});
});

test('scales nutrients for changed portion weight',()=>{
  assert.deepEqual(scaleNutrition({calories:200,proteinGrams:20,carbohydrateGrams:10,fatGrams:8},100,150),
    {calories:300,proteinGrams:30,carbohydrateGrams:15,fatGrams:12});
});

test('rejects zero or invalid portion weights instead of inventing a scale factor',()=>{
  const nutrition={calories:10,proteinGrams:1,carbohydrateGrams:1,fatGrams:1};
  assert.throws(()=>scaleNutrition(nutrition,0,100),/Original food weight/);
  assert.throws(()=>scaleNutrition(nutrition,100,0),/New food weight/);
  assert.throws(()=>scaleNutrition(nutrition,NaN,100),/Original food weight/);
  assert.throws(()=>scaleNutrition(nutrition,100,Infinity),/New food weight/);
});

test('rejects malformed nutrient inputs before scaling',()=>{
  assert.throws(()=>scaleNutrition({calories:10,proteinGrams:-1,carbohydrateGrams:1,fatGrams:1},100,150),/Nutrition values/);
  assert.throws(()=>scaleNutrition({calories:NaN,proteinGrams:1,carbohydrateGrams:1,fatGrams:1},100,150),/Nutrition values/);
});

test('flags material calorie-to-macro discrepancies without changing values',()=>{
  const nutrition={calories:500,proteinGrams:10,carbohydrateGrams:10,fatGrams:10};
  const check=assessMacroConsistency(nutrition);
  assert.equal(check.macroEnergyKcal,170);
  assert.equal(check.differenceKcal,330);
  assert.equal(check.status,'review');
  assert.equal(nutrition.calories,500);
});

test('accepts a plausible 4/4/9 result within screening tolerance',()=>{
  const check=assessMacroConsistency({calories:200,proteinGrams:20,carbohydrateGrams:10,fatGrams:8});
  assert.equal(check.macroEnergyKcal,192);
  assert.equal(check.status,'within-tolerance');
});

test('rechecks item and meal totals after portion edits',()=>{
  const result=assessMealMacroConsistency([
    {id:'a',name:'Rice',nutrition:{calories:200,proteinGrams:4,carbohydrateGrams:44,fatGrams:0.5}},
    {id:'b',name:'Chicken',nutrition:{calories:165,proteinGrams:31,carbohydrateGrams:0,fatGrams:3.6}}
  ]);
  assert.equal(result.items.length,2);
  assert.equal(result.total.reportedCalories,365);
  assert.ok(['within-tolerance','review'].includes(result.total.status));
});
test('matches specific USDA food descriptions without accepting unrelated foods',()=>{
  assert.ok(scoreFdcMatch('chicken breast','Chicken, broilers or fryers, breast, meat only, cooked, roasted')>=0.65);
  assert.ok(scoreFdcMatch('fried rice','Rice, white, long-grain, regular, cooked')<0.65);
});
